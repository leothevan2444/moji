package discovery

import (
	"context"
	"errors"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

type Sort string

const (
	SortRelevance    Sort = "RELEVANCE"
	SortDateDesc     Sort = "DATE_DESC"
	SortDateAsc      Sort = "DATE_ASC"
	SortDurationDesc Sort = "DURATION_DESC"
	SortTitleAsc     Sort = "TITLE_ASC"
)

type MatchedSource struct{ Name, Endpoint, PerformerID, PerformerName string }
type Scene struct {
	Key, SceneID, StashBoxEndpoint, StashBoxName, Title string
	DurationSeconds                                     *int
	Code, Date, StudioName, ImageURL, URL               string
	PerformerNames                                      []string
	DerivedQuery                                        string
}
type Page struct {
	Items         []Scene
	UsedStashBox  *MatchedSource
	FallbackCount int
	SearchedQuery string
}

type TaskCreator interface {
	QueueDiscoveredScene(context.Context, string, string) (*taskruntime.Task, error)
}
type ImageProxy func(context.Context, string, string) string

type Service struct {
	metadata              *metadata.Service
	tasks                 TaskCreator
	images                ImageProxy
	trendingMu            sync.Mutex
	trendingCache         map[string]trendingEntry
	trendingSources       map[string]*trendingSourceState
	codeSupportMu         sync.RWMutex
	codeFilterUnsupported map[string]bool
	now                   func() time.Time
}

func NewService(source *metadata.Service, tasks TaskCreator, images ImageProxy) *Service {
	return &Service{
		metadata:              source,
		tasks:                 tasks,
		images:                images,
		trendingCache:         make(map[string]trendingEntry),
		trendingSources:       make(map[string]*trendingSourceState),
		codeFilterUnsupported: make(map[string]bool),
		now:                   time.Now,
	}
}

func (s *Service) Search(ctx context.Context, query string, limit int, sortBy Sort) (Page, error) {
	return s.searchSource(ctx, query, limit, sortBy, "")
}
func (s *Service) SearchSource(ctx context.Context, query string, limit int, endpoint string) (Page, error) {
	return s.searchSource(ctx, query, limit, SortRelevance, endpoint)
}
func (s *Service) searchSource(ctx context.Context, query string, limit int, sortBy Sort, endpoint string) (Page, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return Page{}, errors.New("discovery: query is required")
	}
	if s.metadata == nil || len(s.metadata.Endpoints()) == 0 {
		return Page{}, errors.New("discovery: no stash-box endpoints configured")
	}
	if limit <= 0 {
		limit = 50
	}
	if limit > 100 {
		limit = 100
	}
	if sortBy == "" {
		sortBy = SortRelevance
	}
	sortField, sortDirection := queryScenesSort(sortBy)
	var lastErr error
	for index, box := range s.metadata.Endpoints() {
		if endpoint != "" && metadata.NormalizeEndpoint(endpoint) != metadata.NormalizeEndpoint(box.Endpoint) {
			continue
		}
		client, ok := s.metadata.Get(box.Endpoint)
		if !ok || client == nil {
			continue
		}
		items, err := s.queryScenesOnEndpoint(ctx, client, box.Endpoint, query, limit, sortField, sortDirection)
		if err != nil {
			lastErr = err
			logging.Warnf("discovery: search failed endpoint=%s query=%q: %v", box.Endpoint, query, err)
			continue
		}
		if len(items) == 0 {
			continue
		}
		page := Page{Items: make([]Scene, 0, min(limit, len(items))), UsedStashBox: &MatchedSource{Name: box.Name, Endpoint: box.Endpoint}, FallbackCount: index, SearchedQuery: query}
		for _, raw := range items {
			if raw == nil {
				continue
			}
			item := sceneFromStashBox(raw, box)
			if s.images != nil {
				item.ImageURL = s.images(ctx, box.Endpoint, item.ImageURL)
			}
			page.Items = append(page.Items, item)
			if len(page.Items) >= limit {
				break
			}
		}
		sortScenes(page.Items, sortBy)
		return page, nil
	}
	if lastErr != nil {
		return Page{Items: []Scene{}, SearchedQuery: query}, lastErr
	}
	return Page{Items: []Scene{}, SearchedQuery: query}, nil
}

type sceneSearchPlan struct {
	code string
	text string
}

func (s *Service) queryScenesOnEndpoint(
	ctx context.Context,
	client metadata.Client,
	endpoint string,
	query string,
	limit int,
	sortField stashboxgraphql.SceneSortEnum,
	sortDirection stashboxgraphql.SortDirectionEnum,
) ([]*stashboxgraphql.SceneFragment, error) {
	endpointKey := metadata.NormalizeEndpoint(endpoint)
	plans := sceneSearchPlans(query, !s.isCodeFilterUnsupported(endpointKey))
	for _, plan := range plans {
		if plan.code != "" && s.isCodeFilterUnsupported(endpointKey) {
			continue
		}
		input := stashboxgraphql.SceneQueryInput{
			Page:      1,
			PerPage:   limit,
			Sort:      sortField,
			Direction: sortDirection,
		}
		if plan.code != "" {
			input.Code = &stashboxgraphql.StringCriterionInput{
				Value:    plan.code,
				Modifier: stashboxgraphql.CriterionModifierIncludes,
			}
		} else {
			text := plan.text
			input.Text = &text
		}
		result, err := client.QueryScenesPage(ctx, input)
		if err != nil {
			if plan.code != "" && isUnsupportedCodeFieldError(err) {
				s.markCodeFilterUnsupported(endpointKey)
				continue
			}
			return nil, err
		}
		if len(result.Scenes) > 0 {
			return result.Scenes, nil
		}
	}
	return nil, nil
}

func (s *Service) isCodeFilterUnsupported(endpointKey string) bool {
	s.codeSupportMu.RLock()
	unsupported := s.codeFilterUnsupported[endpointKey]
	s.codeSupportMu.RUnlock()
	return unsupported
}

func (s *Service) markCodeFilterUnsupported(endpointKey string) {
	s.codeSupportMu.Lock()
	if s.codeFilterUnsupported == nil {
		s.codeFilterUnsupported = make(map[string]bool)
	}
	s.codeFilterUnsupported[endpointKey] = true
	s.codeSupportMu.Unlock()
}

// Stash-Box queryScenes `text` searches titles/details only, not scene codes.
// Code-like inputs query `code` first with automatic fallback to `text`.
func sceneSearchPlans(query string, codeSupported bool) []sceneSearchPlan {
	if !codeSupported {
		return []sceneSearchPlan{{text: query}}
	}
	compact, hasDigit, hasSep, allUpperLetter := classifyASCIIToken(query)
	if !compact {
		return []sceneSearchPlan{{text: query}}
	}
	if hasDigit || hasSep {
		plans := []sceneSearchPlan{{code: query}}
		if variant := hyphenatedCodeVariant(query); variant != "" {
			plans = append(plans, sceneSearchPlan{code: variant})
		}
		return append(plans, sceneSearchPlan{text: query})
	}
	if allUpperLetter && len(query) >= 2 && len(query) <= 6 {
		return []sceneSearchPlan{{code: query}, {text: query}}
	}
	return []sceneSearchPlan{{text: query}, {code: query}}
}

func classifyASCIIToken(s string) (compact, hasDigit, hasSep, allUpperLetter bool) {
	if s == "" {
		return false, false, false, false
	}
	allUpperLetter = true
	for i := 0; i < len(s); i++ {
		c := s[i]
		switch {
		case c >= 'A' && c <= 'Z':
		case c >= 'a' && c <= 'z':
			allUpperLetter = false
		case c >= '0' && c <= '9':
			hasDigit = true
			allUpperLetter = false
		case c == '-' || c == '_':
			hasSep = true
			allUpperLetter = false
		default:
			return false, false, false, false
		}
	}
	return true, hasDigit, hasSep, allUpperLetter
}

func hyphenatedCodeVariant(s string) string {
	lettersEnd := 0
	for lettersEnd < len(s) {
		c := s[lettersEnd]
		if (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') {
			lettersEnd++
			continue
		}
		break
	}
	digitsLen := len(s) - lettersEnd
	if lettersEnd < 2 || lettersEnd > 8 || digitsLen < 2 || digitsLen > 6 {
		return ""
	}
	for i := lettersEnd; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return ""
		}
	}
	return s[:lettersEnd] + "-" + s[lettersEnd:]
}

func isUnsupportedCodeFieldError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	if !strings.Contains(msg, "code") {
		return false
	}
	return strings.Contains(msg, "not defined") ||
		strings.Contains(msg, "unknown field") ||
		strings.Contains(msg, "graphql_validation_failed") ||
		strings.Contains(msg, "cannot query field") ||
		strings.Contains(msg, "undefined field")
}

func (s *Service) Queue(ctx context.Context, sceneID, endpoint string) (*taskruntime.Task, error) {
	if s.tasks == nil {
		return nil, errors.New("discovery: task creator is not configured")
	}
	return s.tasks.QueueDiscoveredScene(ctx, sceneID, endpoint)
}

func sceneFromStashBox(scene *stashboxgraphql.SceneFragment, box metadata.StashBoxEndpoint) Scene {
	names := make([]string, 0, len(scene.Performers))
	for _, a := range scene.Performers {
		if a != nil && a.Performer != nil && strings.TrimSpace(a.Performer.Name) != "" {
			names = append(names, strings.TrimSpace(a.Performer.Name))
		}
	}
	studio := ""
	if scene.Studio != nil {
		studio = strings.TrimSpace(scene.Studio.Name)
	}
	return Scene{Key: "stashbox-search:" + metadata.EndpointKey(box.Endpoint) + ":" + scene.ID, SceneID: scene.ID, StashBoxEndpoint: box.Endpoint, StashBoxName: box.Name, Title: value(scene.Title), DurationSeconds: scene.Duration, Code: value(scene.Code), Date: value(scene.Date), StudioName: studio, ImageURL: metadata.SceneImageURL(scene), URL: metadata.SceneURL(scene), PerformerNames: names, DerivedQuery: value(scene.Code)}
}
func value(v *string) string {
	if v == nil {
		return ""
	}
	return strings.TrimSpace(*v)
}
func queryScenesSort(by Sort) (stashboxgraphql.SceneSortEnum, stashboxgraphql.SortDirectionEnum) {
	switch by {
	case SortDateAsc:
		return stashboxgraphql.SceneSortEnumDate, stashboxgraphql.SortDirectionEnumAsc
	case SortTitleAsc:
		return stashboxgraphql.SceneSortEnumTitle, stashboxgraphql.SortDirectionEnumAsc
	default:
		return stashboxgraphql.SceneSortEnumDate, stashboxgraphql.SortDirectionEnumDesc
	}
}

func sortScenes(items []Scene, by Sort) {
	switch by {
	case SortDateDesc:
		sort.SliceStable(items, func(i, j int) bool { return desc(items[i].Date, items[j].Date) })
	case SortDateAsc:
		sort.SliceStable(items, func(i, j int) bool { return desc(items[j].Date, items[i].Date) })
	case SortDurationDesc:
		sort.SliceStable(items, func(i, j int) bool {
			a, b := items[i].DurationSeconds, items[j].DurationSeconds
			return a != nil && (b == nil || *a > *b)
		})
	case SortTitleAsc:
		sort.SliceStable(items, func(i, j int) bool { return strings.ToLower(items[i].Title) < strings.ToLower(items[j].Title) })
	}
}
func desc(a, b string) bool { return a != "" && (b == "" || a > b) }
