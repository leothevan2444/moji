// Package stashbox provides a generic Stash-Box GraphQL client. It is not
// specific to JAVStash; the endpoint URL is provided by the caller (typically
// the list of Stash-Box instances configured inside the user's Stash server).
package stashbox

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Yamashou/gqlgenc/clientv2"
	"github.com/leothevan2444/moji/pkg/stashbox/graphql"
	"golang.org/x/sync/singleflight"
	"golang.org/x/time/rate"
)

const (
	DefaultAppName    = "Moji"
	DefaultAppVersion = "dev"

	// DefaultMaxRequestsPerMinute is intentionally below the 60 req/min API limit
	// to leave headroom when Stash shares the same Stash-Box API key.
	DefaultMaxRequestsPerMinute = 30
	MaxSafeRequestsPerMinute    = 50

	defaultUsernameRetryDelay = 10 * time.Minute
	usernameResolveTimeout    = 5 * time.Second
	defaultRateLimitBackoff   = 15 * time.Second
	maxRateLimitBackoff       = 2 * time.Minute
	maxRetryAfterHeader       = 10 * time.Minute
)

type skipUserResolveKey struct{}

// Client represents the client interface to access a Stash-Box instance.
type Client struct {
	endpoint   string
	apiKey     string
	appName    string
	appVersion string
	graphql    *graphql.Client
	httpClient *http.Client
	gate       *rateGate
	now        func() time.Time

	maxRequestsPerMinute int

	userMu             sync.Mutex
	username           string
	usernameResolved   bool
	usernameRetryAfter time.Time
	userFlight         singleflight.Group
}

type ClientOption func(*Client)

func MaxRequestsPerMinute(n int) ClientOption {
	return func(c *Client) {
		if n > 0 {
			c.maxRequestsPerMinute = n
		}
	}
}

func AppName(name string) ClientOption {
	return func(c *Client) {
		if clean := sanitizeHeaderValue(name); clean != "" {
			c.appName = clean
		}
	}
}

func AppVersion(version string) ClientOption {
	return func(c *Client) {
		if clean := sanitizeHeaderValue(version); clean != "" {
			c.appVersion = clean
		}
	}
}

func Username(username string) ClientOption {
	return func(c *Client) {
		if clean := sanitizeHeaderValue(username); clean != "" {
			c.username = clean
			c.usernameResolved = true
		}
	}
}

func HTTPClient(client *http.Client) ClientOption {
	return func(c *Client) {
		if client != nil {
			c.httpClient = client
		}
	}
}

// FormatUserAgent formats a Stash-Box compliant User-Agent header value.
func FormatUserAgent(appName, appVersion, username string) string {
	name := sanitizeHeaderValue(appName)
	if name == "" {
		name = DefaultAppName
	}
	version := sanitizeHeaderValue(appVersion)
	if version == "" {
		version = DefaultAppVersion
	}
	user := sanitizeHeaderValue(username)
	if user == "" {
		return fmt.Sprintf("%s/%s", name, version)
	}
	return fmt.Sprintf("%s/%s (user: %s)", name, version, user)
}

func sanitizeHeaderValue(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	var b strings.Builder
	b.Grow(len(trimmed))
	for _, r := range trimmed {
		if r < 0x20 || r == 0x7f {
			continue
		}
		b.WriteRune(r)
	}
	return strings.TrimSpace(b.String())
}

// ParseRetryAfter parses an HTTP Retry-After header value (seconds or HTTP-date).
func ParseRetryAfter(value string, now time.Time) (time.Duration, bool) {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return 0, false
	}
	if secs, err := strconv.Atoi(trimmed); err == nil {
		if secs <= 0 {
			return 0, false
		}
		d := time.Duration(secs) * time.Second
		if d > maxRetryAfterHeader {
			d = maxRetryAfterHeader
		}
		return d, true
	}
	parsed, err := http.ParseTime(trimmed)
	if err != nil {
		return 0, false
	}
	d := parsed.Sub(now)
	if d <= 0 {
		return 0, false
	}
	if d > maxRetryAfterHeader {
		d = maxRetryAfterHeader
	}
	return d, true
}

type rateGate struct {
	limiter        *rate.Limiter
	mu             sync.Mutex
	backoffUntil   time.Time
	consecutive429 int
	now            func() time.Time
}

func newRateGate(rpm int, now func() time.Time) *rateGate {
	perSec := float64(rpm) / 60
	return &rateGate{
		limiter: rate.NewLimiter(rate.Limit(perSec), 1),
		now:     now,
	}
}

func (g *rateGate) backoffRemaining() time.Duration {
	g.mu.Lock()
	until := g.backoffUntil
	g.mu.Unlock()
	if until.IsZero() {
		return 0
	}
	return until.Sub(g.now())
}

func (g *rateGate) Wait(ctx context.Context) error {
	for {
		if wait := g.backoffRemaining(); wait > 0 {
			timer := time.NewTimer(wait)
			select {
			case <-ctx.Done():
				timer.Stop()
				return ctx.Err()
			case <-timer.C:
			}
		}
		if err := g.limiter.Wait(ctx); err != nil {
			return err
		}
		if g.backoffRemaining() <= 0 {
			return nil
		}
	}
}

func (g *rateGate) RecordSuccess() {
	g.mu.Lock()
	g.consecutive429 = 0
	g.mu.Unlock()
}

func (g *rateGate) RecordRateLimit(retryAfter time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.consecutive429++
	delay := retryAfter
	if delay <= 0 {
		shift := min(g.consecutive429-1, 3)
		delay = min(defaultRateLimitBackoff<<shift, maxRateLimitBackoff)
	} else if delay > maxRetryAfterHeader {
		delay = maxRetryAfterHeader
	}
	until := g.now().Add(delay)
	if until.After(g.backoffUntil) {
		g.backoffUntil = until
	}
}

type rateLimitTransport struct {
	base http.RoundTripper
	gate *rateGate
	now  func() time.Time
}

func (t *rateLimitTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	resp, err := t.base.RoundTrip(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode == http.StatusTooManyRequests {
		retryAfter, _ := ParseRetryAfter(resp.Header.Get("Retry-After"), t.now())
		t.gate.RecordRateLimit(retryAfter)
	} else if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		t.gate.RecordSuccess()
	}
	return resp, nil
}

func wrapHTTPClient(base *http.Client, gate *rateGate, now func() time.Time) *http.Client {
	if base == nil {
		base = http.DefaultClient
	}
	cloned := *base
	transport := cloned.Transport
	if transport == nil {
		transport = http.DefaultTransport
	}
	cloned.Transport = &rateLimitTransport{base: transport, gate: gate, now: now}
	return &cloned
}

func (c *Client) setUserAgentHeader() clientv2.RequestInterceptor {
	return func(ctx context.Context, req *http.Request, gqlInfo *clientv2.GQLRequestInfo, res interface{}, next clientv2.RequestInterceptorFunc) error {
		var ua string
		if skip, _ := ctx.Value(skipUserResolveKey{}).(bool); skip || (gqlInfo != nil && gqlInfo.Request != nil && gqlInfo.Request.OperationName == "Me") {
			ua = c.baseUserAgent()
		} else {
			ua = c.ResolveUserAgent(ctx)
		}
		req.Header.Set("User-Agent", ua)
		return next(ctx, req, gqlInfo, res)
	}
}

func setApiKeyHeader(apiKey string) clientv2.RequestInterceptor {
	return func(ctx context.Context, req *http.Request, gqlInfo *clientv2.GQLRequestInfo, res interface{}, next clientv2.RequestInterceptorFunc) error {
		req.Header.Set("ApiKey", apiKey)
		return next(ctx, req, gqlInfo, res)
	}
}

func (c *Client) rateLimitInterceptor() clientv2.RequestInterceptor {
	return func(ctx context.Context, req *http.Request, gqlInfo *clientv2.GQLRequestInfo, res interface{}, next clientv2.RequestInterceptorFunc) error {
		if err := c.gate.Wait(ctx); err != nil {
			return err
		}
		return next(ctx, req, gqlInfo, res)
	}
}

// NewClient creates a new Stash-Box client bound to the given endpoint. The
// API key is sent as the `ApiKey` header on every request. Pass an empty
// `endpoint` to skip constructing a usable client (the caller can still hold
// onto a placeholder for tests); in practice callers should always supply a
// real URL.
func NewClient(endpoint, apiKey string, opts ...ClientOption) *Client {
	ret := &Client{
		endpoint:             endpoint,
		apiKey:               strings.TrimSpace(apiKey),
		appName:              DefaultAppName,
		appVersion:           DefaultAppVersion,
		httpClient:           http.DefaultClient,
		maxRequestsPerMinute: DefaultMaxRequestsPerMinute,
		now:                  time.Now,
	}
	for _, opt := range opts {
		opt(ret)
	}

	ret.gate = newRateGate(ret.maxRequestsPerMinute, ret.now)
	wrappedHTTP := wrapHTTPClient(ret.httpClient, ret.gate, ret.now)

	uaHeader := ret.setUserAgentHeader()
	authHeader := setApiKeyHeader(apiKey)
	limitRequests := ret.rateLimitInterceptor()

	gql := graphql.Client{
		Client: clientv2.NewClient(wrappedHTTP, endpoint, nil, uaHeader, authHeader, limitRequests),
	}
	ret.graphql = &gql

	return ret
}

// Endpoint returns the GraphQL endpoint URL the client is bound to.
func (c *Client) Endpoint() string {
	return c.endpoint
}

// MaxRequestsPerMinute returns the effective request rate limit configured on the client.
func (c *Client) MaxRequestsPerMinute() int {
	if c == nil {
		return 0
	}
	return c.maxRequestsPerMinute
}

func (c *Client) baseUserAgent() string {
	return FormatUserAgent(c.appName, c.appVersion, "")
}

// ResolveUserAgent returns the User-Agent header value, resolving and caching
// the authenticated Stash-Box username via `me` once when an API key is configured.
func (c *Client) ResolveUserAgent(ctx context.Context) string {
	if c == nil {
		return FormatUserAgent(DefaultAppName, DefaultAppVersion, "")
	}
	if c.apiKey == "" || strings.TrimSpace(c.endpoint) == "" {
		return c.baseUserAgent()
	}

	c.userMu.Lock()
	if c.usernameResolved {
		user := c.username
		c.userMu.Unlock()
		return FormatUserAgent(c.appName, c.appVersion, user)
	}
	if !c.usernameRetryAfter.IsZero() && c.now().Before(c.usernameRetryAfter) {
		c.userMu.Unlock()
		return c.baseUserAgent()
	}
	c.userMu.Unlock()

	if ctx.Err() != nil {
		return c.baseUserAgent()
	}

	ch := c.userFlight.DoChan("me", func() (any, error) {
		meCtx, cancel := context.WithTimeout(context.WithValue(context.WithoutCancel(ctx), skipUserResolveKey{}, true), usernameResolveTimeout)
		defer cancel()
		me, err := c.Me(meCtx)
		c.userMu.Lock()
		defer c.userMu.Unlock()
		if err == nil && me != nil {
			if name := sanitizeHeaderValue(me.Name); name != "" {
				c.username = name
				c.usernameResolved = true
				c.usernameRetryAfter = time.Time{}
				return name, nil
			}
		}
		c.usernameRetryAfter = c.now().Add(defaultUsernameRetryDelay)
		return "", err
	})

	select {
	case <-ctx.Done():
		return c.baseUserAgent()
	case res := <-ch:
		user, _ := res.Val.(string)
		return FormatUserAgent(c.appName, c.appVersion, user)
	}
}

// WaitRateLimit blocks until the endpoint's shared rate limiter and backoff window allow a request.
func (c *Client) WaitRateLimit(ctx context.Context) error {
	if c == nil || c.gate == nil {
		return nil
	}
	return c.gate.Wait(ctx)
}

// RecordRateLimit notifies the endpoint's shared gate of an upstream HTTP 429 response.
func (c *Client) RecordRateLimit(retryAfter time.Duration) {
	if c == nil || c.gate == nil {
		return
	}
	c.gate.RecordRateLimit(retryAfter)
}

func (c *Client) Me(ctx context.Context) (*graphql.Me_Me, error) {
	resp, err := c.graphql.Me(ctx)
	if err != nil {
		return nil, err
	}
	return resp.Me, nil
}

func (c *Client) GetVersion(ctx context.Context) (*graphql.GetVersion_Version, error) {
	resp, err := c.graphql.GetVersion(ctx)
	if err != nil {
		return nil, err
	}

	return &resp.Version, nil
}
