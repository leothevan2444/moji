package metadata

import (
	"context"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/pkg/stash"
	stashboxpkg "github.com/leothevan2444/moji/pkg/stashbox"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

type Client interface {
	FindPerformerByID(context.Context, string) (*stashboxgraphql.PerformerFragment, error)
	FindSceneByID(context.Context, string) (*stashboxgraphql.SceneFragment, error)
	QueryScenes(context.Context, stashboxgraphql.SceneQueryInput) ([]*stashboxgraphql.SceneFragment, error)
	QueryScenesPage(context.Context, stashboxgraphql.SceneQueryInput) (stashboxpkg.ScenePage, error)
}

type httpPolicyClient interface {
	ResolveUserAgent(context.Context) string
	WaitRateLimit(context.Context) error
	RecordRateLimit(time.Duration)
}

// EffectiveMaxRequestsPerMinute returns the request budget Moji applies for a
// Stash-configured Stash-Box endpoint. Unconfigured endpoints fall back to the
// conservative default and configured values are capped to leave shared-key
// headroom under the 60 requests/minute rule.
func EffectiveMaxRequestsPerMinute(configured int) int {
	if configured <= 0 {
		return stashboxpkg.DefaultMaxRequestsPerMinute
	}
	if configured > stashboxpkg.MaxSafeRequestsPerMinute {
		return stashboxpkg.MaxSafeRequestsPerMinute
	}
	return configured
}

// StashBoxEndpoint is the public description of a Stash-Box instance. The API
// key is intentionally hidden from the GraphQL surface; callers that need to
// build a real client can read it via the registry's internal accessors.
type StashBoxEndpoint struct {
	Name                 string
	Endpoint             string
	APIKeyConfigured     bool
	MaxRequestsPerMinute int
}

// StashboxClientFactory constructs a Stash-Box client bound to a specific
// endpoint. The default implementation wraps `pkg/stashbox.NewClient`.
type ClientFactory interface {
	NewClient(box stash.StashBoxEndpoint) Client
}

// defaultClientFactory uses the real pkg/stashbox client builder.
type defaultClientFactory struct {
	appVersion string
}

func (f defaultClientFactory) NewClient(box stash.StashBoxEndpoint) Client {
	return stashboxpkg.NewClient(
		box.Endpoint,
		box.APIKey,
		stashboxpkg.MaxRequestsPerMinute(EffectiveMaxRequestsPerMinute(box.MaxRequestsPerMinute)),
		stashboxpkg.AppVersion(f.appVersion),
	)
}

// NewDefaultRegistry returns a registry backed by the real Stash-Box
// client builder.
func NewDefaultRegistry() *Registry {
	return NewDefaultRegistryWithVersion("")
}

// NewDefaultRegistryWithVersion returns a registry backed by the real Stash-Box
// client builder configured with the running application version for User-Agent headers.
func NewDefaultRegistryWithVersion(appVersion string) *Registry {
	reg := NewRegistry(defaultClientFactory{appVersion: appVersion})
	reg.appVersion = appVersion
	return reg
}

// Registry caches Stash-Box clients keyed by endpoint URL so application
// services can dispatch lookups to the correct backend.
type Registry struct {
	mu         sync.RWMutex
	appVersion string
	clients    map[string]Client
	specs      map[string]stash.StashBoxEndpoint
	factory    ClientFactory
	order      []string
	keys       map[string]StashBoxEndpoint
}

func NewRegistry(factory ClientFactory) *Registry {
	return &Registry{
		clients: map[string]Client{},
		specs:   map[string]stash.StashBoxEndpoint{},
		factory: factory,
		keys:    map[string]StashBoxEndpoint{},
	}
}

func (r *Registry) SetFactory(factory ClientFactory) {
	r.mu.Lock()
	r.factory = factory
	r.mu.Unlock()
}

// Replace rebuilds the registry from the given Stash-Box list. Existing
// clients for endpoints that no longer exist are dropped; new endpoints get
// fresh clients built via the factory.
func (r *Registry) Replace(boxes []stash.StashBoxEndpoint) {
	if r == nil {
		return
	}

	r.mu.RLock()
	existingClients := make(map[string]Client, len(r.clients))
	for key, client := range r.clients {
		existingClients[key] = client
	}
	existingSpecs := make(map[string]stash.StashBoxEndpoint, len(r.specs))
	for key, spec := range r.specs {
		existingSpecs[key] = spec
	}
	r.mu.RUnlock()

	next := make(map[string]Client, len(boxes))
	nextSpecs := make(map[string]stash.StashBoxEndpoint, len(boxes))
	nextKeys := make(map[string]StashBoxEndpoint, len(boxes))
	order := make([]string, 0, len(boxes))
	for _, box := range boxes {
		key := NormalizeEndpoint(box.Endpoint)
		if key == "" {
			continue
		}
		if _, exists := next[key]; exists {
			continue
		}
		// Reuse the existing client only when its auth / rate-limit config is
		// unchanged; otherwise rebuild so runtime refreshes take effect.
		if existing, ok := existingClients[key]; ok && sameClientConfig(existingSpecs[key], box) {
			next[key] = existing
		} else {
			next[key] = r.factory.NewClient(box)
		}
		nextSpecs[key] = box
		nextKeys[key] = StashBoxEndpoint{
			Name:                 box.Name,
			Endpoint:             box.Endpoint,
			APIKeyConfigured:     strings.TrimSpace(box.APIKey) != "",
			MaxRequestsPerMinute: EffectiveMaxRequestsPerMinute(box.MaxRequestsPerMinute),
		}
		order = append(order, key)
	}

	r.mu.Lock()
	r.clients = next
	r.specs = nextSpecs
	r.keys = nextKeys
	r.order = order
	r.mu.Unlock()
}

func sameClientConfig(left, right stash.StashBoxEndpoint) bool {
	return NormalizeEndpoint(left.Endpoint) == NormalizeEndpoint(right.Endpoint) &&
		left.APIKey == right.APIKey &&
		EffectiveMaxRequestsPerMinute(left.MaxRequestsPerMinute) == EffectiveMaxRequestsPerMinute(right.MaxRequestsPerMinute)
}

// Get returns the client for a normalized endpoint, or false if none is
// configured.
func (r *Registry) Get(endpoint string) (Client, bool) {
	if r == nil {
		return nil, false
	}
	key := NormalizeEndpoint(endpoint)
	r.mu.RLock()
	defer r.mu.RUnlock()
	client, ok := r.clients[key]
	return client, ok
}

// Endpoints returns a snapshot of the currently configured Stash-Box
// endpoints, in the order they were last received from Stash.
func (r *Registry) Endpoints() []StashBoxEndpoint {
	if r == nil {
		return nil
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]StashBoxEndpoint, 0, len(r.order))
	for _, key := range r.order {
		if ep, ok := r.keys[key]; ok {
			out = append(out, ep)
		}
	}
	return out
}

func (r *Registry) APIKey(endpoint string) string {
	if r == nil {
		return ""
	}
	key := NormalizeEndpoint(endpoint)
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.specs[key].APIKey
}

// UserAgent returns the compliant User-Agent for requests targeting instanceURL.
func (r *Registry) UserAgent(ctx context.Context, instanceURL string) string {
	if client, ok := r.policyClientForOrigin(instanceURL); ok {
		return client.ResolveUserAgent(ctx)
	}
	version := ""
	if r != nil {
		r.mu.RLock()
		version = r.appVersion
		r.mu.RUnlock()
	}
	return stashboxpkg.FormatUserAgent(stashboxpkg.DefaultAppName, version, "")
}

// Wait blocks on the endpoint's shared rate limiter and backoff window.
func (r *Registry) Wait(ctx context.Context, instanceURL string) error {
	if client, ok := r.policyClientForOrigin(instanceURL); ok {
		return client.WaitRateLimit(ctx)
	}
	return nil
}

// RecordRateLimit propagates an upstream HTTP 429 response into the endpoint's shared gate.
func (r *Registry) RecordRateLimit(instanceURL string, retryAfter time.Duration) {
	if client, ok := r.policyClientForOrigin(instanceURL); ok {
		client.RecordRateLimit(retryAfter)
	}
}

func (r *Registry) policyClientForOrigin(instanceURL string) (httpPolicyClient, bool) {
	if r == nil {
		return nil, false
	}
	targetOrigin := originKey(instanceURL)
	if targetOrigin == "" {
		return nil, false
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	for _, key := range r.order {
		if originKey(key) != targetOrigin {
			continue
		}
		if policy, ok := r.clients[key].(httpPolicyClient); ok {
			return policy, true
		}
	}
	return nil, false
}

func originKey(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	return strings.ToLower(u.Scheme) + "://" + strings.ToLower(u.Host)
}

// NormalizeEndpoint trims surrounding whitespace and lowercases the endpoint
// for registry keys. It does not rewrite paths or remove trailing slashes.
func NormalizeEndpoint(endpoint string) string {
	return strings.ToLower(strings.TrimSpace(endpoint))
}

// EndpointKey produces a filesystem/key-safe identifier for an endpoint.
func EndpointKey(endpoint string) string {
	return strings.NewReplacer("/", "_", ":", "_").Replace(NormalizeEndpoint(endpoint))
}
