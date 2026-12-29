package performer

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/stashboxcache"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

// GetPerformerProfile never contacts external metadata sources.
func (s *Service) GetPerformerProfile(ctx context.Context, performerID string) (Detail, error) {
	performer, err := s.findPerformer(ctx, performerID)
	if err != nil {
		return Detail{}, err
	}
	if performer == nil {
		return Detail{}, fmt.Errorf("performer: performer %q not found", performerID)
	}

	return s.profileFromStash(ctx, performer), nil
}

func (s *Service) profileFromStash(ctx context.Context, performer *stashgraphql.PerformerFragment) Detail {
	item := FromStashFragment(performer, s.customFieldKey)
	item.ImagePath = s.proxyStashImage(ctx, item.ImagePath)
	detail := Detail{
		Performer:      item,
		Disambiguation: stringValue(performer.Disambiguation),
		Birthdate:      stringValue(performer.Birthdate),
		Ethnicity:      stringValue(performer.Ethnicity),
		Country:        stringValue(performer.Country),
		EyeColor:       stringValue(performer.EyeColor),
		HeightCm:       performer.HeightCm,
		Rating100:      performer.Rating100,
		URLs:           append([]string(nil), performerURLs(performer)...),
	}

	return detail
}

func (s *Service) GetPerformerDetail(ctx context.Context, performerID string) (Detail, error) {
	performer, err := s.findPerformer(ctx, performerID)
	if err != nil {
		return Detail{}, err
	}
	if performer == nil {
		return Detail{}, fmt.Errorf("performer: performer %q not found", performerID)
	}
	detail := s.profileFromStash(ctx, performer)
	target, err := s.metadata.ResolvePerformerWithPolicy(ctx, performer, metadata.StaleWhileRevalidate)
	if err != nil && !errors.Is(err, metadata.ErrNoPerformerMapping) {
		return Detail{}, err
	}
	if target != nil {
		detail.MatchedStashBox = &MatchedStashBox{
			Name:          target.Name,
			Endpoint:      target.Endpoint,
			PerformerID:   target.Performer.ID,
			PerformerName: target.Performer.Name,
		}
	}
	// Summary counts use all sources and no scene filters. Keep the existing
	// incremental cache policy rather than downloading the full source catalog.
	scenes, stashCount, sourceCount, _, complete, stale, _, latest, err := s.loadPerformerScenes(ctx, performer, SceneQuery{Source: SceneSourceFilterAll, InLibrary: LibraryFilterAll, Page: 1, PageSize: 12}, false, metadata.StaleWhileRevalidate)
	if err != nil {
		return Detail{}, err
	}
	if err := s.attachPerformerSceneTasks(ctx, scenes); err != nil {
		return Detail{}, err
	}
	detail.TotalSceneCount = len(scenes)
	detail.StashSceneCount = stashCount
	detail.StashBoxSceneCount = sourceCount
	detail.DedupedSceneCount = len(scenes)
	detail.ActiveTaskCount = countActivePerformerSceneTasks(scenes)
	detail.SceneStatsComplete = complete
	detail.SceneStatsStale = stale
	detail.LatestRelease = latest
	return detail, nil
}

func countActivePerformerSceneTasks(scenes []Scene) int {
	ids := make(map[string]struct{})
	for _, scene := range scenes {
		if task := scene.MojiTask; task != nil && task.ID != "" && task.Stage != taskruntime.TaskStageCompleted {
			ids[task.ID] = struct{}{}
		}
	}
	return len(ids)
}

func (s *Service) ListPerformerScenes(ctx context.Context, performerID string, query SceneQuery) (ScenePage, error) {
	return s.listPerformerScenesWithPolicy(ctx, performerID, query, metadata.StaleWhileRevalidate)
}

func (s *Service) RefreshPerformerScenes(ctx context.Context, performerID string, query SceneQuery) (ScenePage, error) {
	return s.listPerformerScenesWithPolicy(ctx, performerID, query, metadata.ForceRefresh)
}

func (s *Service) listPerformerScenesWithPolicy(ctx context.Context, performerID string, query SceneQuery, policy metadata.CachePolicy) (ScenePage, error) {
	performer, err := s.findPerformer(ctx, performerID)
	if err != nil {
		return ScenePage{}, err
	}
	if performer == nil {
		return ScenePage{}, fmt.Errorf("performer: performer %q not found", performerID)
	}
	return s.buildPerformerScenePageWithPolicy(ctx, performer, query, policy)
}

func (s *Service) buildPerformerScenePage(ctx context.Context, performer *stashgraphql.PerformerFragment, query SceneQuery) (ScenePage, error) {
	return s.buildPerformerScenePageWithPolicy(ctx, performer, query, metadata.StaleWhileRevalidate)
}

func (s *Service) buildPerformerScenePageWithPolicy(ctx context.Context, performer *stashgraphql.PerformerFragment, query SceneQuery, policy metadata.CachePolicy) (ScenePage, error) {
	query = normalizePerformerSceneQuery(query)

	flat, stashSceneCount, stashBoxCount, cacheLoaded, cacheComplete, cacheStale, cacheUpdatedAt, _, err := s.loadPerformerScenes(ctx, performer, query, false, policy)
	if err != nil {
		return ScenePage{}, err
	}

	filtered := make([]Scene, 0, len(flat))
	for _, item := range flat {
		if !matchesPerformerScene(item, query) {
			continue
		}
		filtered = append(filtered, item)
	}

	sort.Slice(filtered, func(i, j int) bool {
		left := filtered[i]
		right := filtered[j]
		if left.Date != right.Date {
			if left.Date == "" {
				return false
			}
			if right.Date == "" {
				return true
			}
			return left.Date > right.Date
		}
		if left.InLibrary != right.InLibrary {
			return left.InLibrary
		}
		leftKey := strings.ToLower(strings.TrimSpace(left.Code + " " + left.Title))
		rightKey := strings.ToLower(strings.TrimSpace(right.Code + " " + right.Title))
		return leftKey < rightKey
	})

	totalCount := len(filtered)
	totalCountExact := cacheComplete || query.Source == SceneSourceFilterStash
	if query.Source == SceneSourceFilterStashBox && query.Search == "" && query.InLibrary == LibraryFilterAll && query.Cast == SceneCastFilterAll {
		totalCount = stashBoxCount
		totalCountExact = true
	}
	totalPages := 0
	if totalCountExact && totalCount > 0 {
		totalPages = (totalCount + query.PageSize - 1) / query.PageSize
	}
	if totalPages > 0 && query.Page > totalPages {
		query.Page = totalPages
	}

	start := 0
	end := 0
	if totalCount > 0 {
		start = (query.Page - 1) * query.PageSize
		if start > totalCount {
			start = totalCount
		}
		end = start + query.PageSize
		if end > totalCount {
			end = totalCount
		}
	}

	pageItems := append([]Scene(nil), filtered[start:end]...)
	s.proxyPerformerScenes(ctx, pageItems)
	if err := s.attachPerformerSceneUpcoming(ctx, pageItems); err != nil {
		return ScenePage{}, err
	}
	if err := s.attachPerformerSceneTasks(ctx, pageItems); err != nil {
		return ScenePage{}, err
	}

	return ScenePage{
		Items:               pageItems,
		Page:                query.Page,
		PageSize:            query.PageSize,
		TotalCount:          totalCount,
		TotalPages:          totalPages,
		HasPrevPage:         query.Page > 1 && totalPages > 0,
		HasNextPage:         (totalCountExact && query.Page < totalPages) || (!totalCountExact && (!cacheComplete || end < totalCount)),
		StashSceneCount:     stashSceneCount,
		StashBoxCount:       stashBoxCount,
		DedupedCount:        len(flat),
		TotalCountExact:     totalCountExact,
		CacheComplete:       cacheComplete,
		CacheStale:          cacheStale,
		StashBoxLoadedCount: cacheLoaded,
		CacheUpdatedAt:      cacheUpdatedAt,
	}, nil
}

func (s *Service) attachPerformerSceneTasks(ctx context.Context, scenes []Scene) error {
	if s.taskLister == nil || len(scenes) == 0 {
		return nil
	}
	tasks, err := s.taskLister.ListTasks(ctx)
	if err != nil {
		return fmt.Errorf("performer: list tasks for performer scenes: %w", err)
	}
	byFilm := make(map[string]*taskruntime.Task, len(tasks))
	for _, task := range tasks {
		if task == nil || task.Film == nil {
			continue
		}
		byFilm[task.Film.Key()] = task
	}
	for index := range scenes {
		item := scenes[index]
		task := byFilm[(film.Snapshot{Endpoint: item.StashBoxEndpoint, SceneID: item.StashBoxSceneID}).Key()]
		if task == nil {
			for _, ref := range item.StashIDs {
				if task = byFilm[(film.Snapshot{Endpoint: ref.Endpoint, SceneID: ref.StashID}).Key()]; task != nil {
					break
				}
			}
		}
		if task == nil {
			continue
		}
		scenes[index].MojiTask = &SceneTask{
			ID:               task.ID,
			Stage:            task.Stage,
			StageStatus:      task.StageStatus,
			StageLabel:       task.StageLabel,
			StageStatusLabel: task.StageStatusLabel,
			Progress:         task.Progress,
		}
	}
	return nil
}

func (s *Service) proxyPerformerScenes(ctx context.Context, scenes []Scene) {
	for i := range scenes {
		if scenes[i].ImageSource == SceneSourceStash {
			scenes[i].ImageURL = s.proxyStashImage(ctx, scenes[i].ImageURL)
		} else {
			scenes[i].ImageURL = s.proxyStashBoxImage(ctx, scenes[i].StashBoxEndpoint, scenes[i].ImageURL)
		}
	}
}

func (s *Service) loadPerformerScenes(ctx context.Context, performer *stashgraphql.PerformerFragment, query SceneQuery, forceAll bool, policy metadata.CachePolicy) ([]Scene, int, int, int, bool, bool, *time.Time, *LatestRelease, error) {
	if performer == nil {
		return nil, 0, 0, 0, true, false, nil, nil, nil
	}

	if query.Source == SceneSourceFilterStash {
		stashScenes, err := s.fetchStashScenes(ctx, performer.ID)
		if err != nil {
			return nil, 0, 0, 0, false, false, nil, nil, err
		}
		flat := make([]Scene, 0, len(stashScenes))
		for _, scene := range stashScenes {
			flat = append(flat, stashSceneToPerformerScene(scene))
		}
		return flat, len(stashScenes), 0, 0, true, false, nil, nil, nil
	}

	var (
		stashScenes []*stashgraphql.SceneFragment
		stashErr    error
		target      *metadata.MatchedPerformer
		targetErr   error
		wg          sync.WaitGroup
	)
	wg.Add(2)
	go func() {
		defer wg.Done()
		stashScenes, stashErr = s.fetchStashScenes(ctx, performer.ID)
	}()
	go func() {
		defer wg.Done()
		target, targetErr = s.metadata.ResolvePerformerWithPolicy(ctx, performer, policy)
	}()
	wg.Wait()

	if stashErr != nil {
		return nil, 0, 0, 0, false, false, nil, nil, stashErr
	}
	if targetErr != nil && !errors.Is(targetErr, metadata.ErrNoPerformerMapping) {
		return nil, 0, 0, 0, false, false, nil, nil, targetErr
	}
	if target == nil || errors.Is(targetErr, metadata.ErrNoPerformerMapping) {
		flat, _, _ := s.mergePerformerScenes(stashScenes, nil, "")
		return flat, len(stashScenes), 0, 0, true, false, nil, nil, nil
	}

	minimum := query.Page*query.PageSize + 1
	if minimum < 40 {
		minimum = 40
	}
	var remoteResult stashboxcache.Result
	for {
		var err error
		remoteResult, err = s.metadata.LoadPerformerScenes(ctx, target, minimum, policy)
		if err != nil {
			return nil, 0, 0, 0, false, false, nil, nil, err
		}
		flat, _, _ := s.mergePerformerScenes(stashScenes, remoteResult.Scenes, target.Endpoint)
		if remoteResult.Complete {
			updated := remoteResult.UpdatedAt
			return flat, len(stashScenes), remoteResult.RemoteCount, remoteResult.LoadedCount, true, remoteResult.Stale, &updated, s.latestSourceRelease(remoteResult.Scenes, time.Now()), nil
		}
		matched := 0
		for _, item := range flat {
			if matchesPerformerScene(item, query) {
				matched++
			}
		}
		if !forceAll && matched >= query.Page*query.PageSize+1 {
			updated := remoteResult.UpdatedAt
			return flat, len(stashScenes), remoteResult.RemoteCount, remoteResult.LoadedCount, remoteResult.Complete, remoteResult.Stale, &updated, s.latestSourceRelease(remoteResult.Scenes, time.Now()), nil
		}
		minimum = remoteResult.LoadedCount + 40
	}
}

func (s *Service) mergePerformerScenes(stashScenes []*stashgraphql.SceneFragment, stashboxScenes []*stashboxgraphql.SceneFragment, endpoint string) ([]Scene, int, int) {

	itemsByID := make(map[string]*Scene, len(stashScenes))
	ordered := make([]*Scene, 0, len(stashScenes))
	stashByEndpointAndID := make(map[string]*stashgraphql.SceneFragment, len(stashScenes))
	for _, scene := range stashScenes {
		item := stashSceneToPerformerScene(scene)
		itemsByID[item.SourceSceneID] = &item
		ordered = append(ordered, &item)
		for _, stashID := range scene.StashIds {
			if stashID == nil || strings.TrimSpace(stashID.StashID) == "" {
				continue
			}
			key := sceneLookupKey(stashID.Endpoint, stashID.StashID)
			if key == "" {
				continue
			}
			if _, exists := stashByEndpointAndID[key]; !exists {
				stashByEndpointAndID[key] = scene
			}
		}
	}

	stashBoxCount := len(stashboxScenes)
	if endpoint != "" {
		for _, scene := range stashboxScenes {
			if scene == nil {
				continue
			}
			matched := stashByEndpointAndID[sceneLookupKey(endpoint, scene.ID)]
			if matched != nil {
				if current, ok := itemsByID[matched.ID]; ok {
					mergeStashBoxIntoStashScene(current, scene, endpoint)
					continue
				}
				item := stashSceneToPerformerScene(matched)
				mergeStashBoxIntoStashScene(&item, scene, endpoint)
				itemsByID[item.SourceSceneID] = &item
				ordered = append(ordered, &item)
				continue
			}

			item := stashBoxSceneToPerformerScene(scene, endpoint)
			ordered = append(ordered, &item)
		}
	}

	flat := make([]Scene, 0, len(ordered))
	for _, item := range ordered {
		if item == nil {
			continue
		}
		flat = append(flat, *item)
	}
	return flat, len(stashScenes), stashBoxCount
}

func (s *Service) fetchStashScenes(ctx context.Context, performerID string) ([]*stashgraphql.SceneFragment, error) {
	return s.sharedStashScenes(ctx, performerID)
}

func (s *Service) fetchStashScenesUnshared(ctx context.Context, performerID string) ([]*stashgraphql.SceneFragment, error) {
	return s.stash.FindScenes(ctx, &stashgraphql.SceneFilterType{
		Performers: &stashgraphql.MultiCriterionInput{
			Value:    []string{performerID},
			Modifier: stashgraphql.CriterionModifierIncludes,
		},
	}, &stashgraphql.FindFilterType{
		Page:      intPointer(1),
		PerPage:   intPointer(-1),
		Sort:      stringPointer("date"),
		Direction: sortDirectionPointer(stashgraphql.SortDirectionEnumDesc),
	})
}

func normalizePerformerSceneQuery(query SceneQuery) SceneQuery {
	query.Search = strings.TrimSpace(query.Search)
	if query.Cast == "" {
		query.Cast = SceneCastFilterAll
	}
	if query.Source == "" {
		query.Source = SceneSourceFilterAll
	}
	if query.InLibrary == "" {
		query.InLibrary = LibraryFilterAll
	}
	if query.Page < 1 {
		query.Page = 1
	}
	if query.PageSize <= 0 {
		query.PageSize = 24
	}
	if query.PageSize > 100 {
		query.PageSize = 100
	}
	return query
}

func matchesPerformerScene(item Scene, query SceneQuery) bool {
	return matchesPerformerSceneSearch(item, query.Search) && matchesPerformerSceneSource(item, query.Source) && matchesPerformerSceneLibrary(item, query.InLibrary) && matchesPerformerSceneCast(item, query.Cast)
}

func matchesPerformerSceneCast(item Scene, filter SceneCastFilter) bool {
	switch filter {
	case SceneCastFilterSolo:
		return item.PerformerCount == 1
	case SceneCastFilterGroup:
		return item.PerformerCount > 1
	default:
		return true
	}
}

func matchesPerformerSceneSearch(item Scene, search string) bool {
	if search == "" {
		return true
	}
	needle := normalize(search)
	return strings.Contains(normalize(item.Title), needle) ||
		strings.Contains(normalize(item.Code), needle) ||
		strings.Contains(normalize(item.StudioName), needle)
}

func matchesPerformerSceneSource(item Scene, filter SceneSourceFilter) bool {
	switch filter {
	case SceneSourceFilterStash:
		return item.HasStashSource
	case SceneSourceFilterStashBox:
		return item.HasStashBoxSource
	default:
		return true
	}
}

func matchesPerformerSceneLibrary(item Scene, filter LibraryFilter) bool {
	switch filter {
	case LibraryFilterInLibrary:
		return item.InLibrary
	case LibraryFilterNotInLibrary:
		return !item.InLibrary
	default:
		return true
	}
}

func stashSceneToPerformerScene(scene *stashgraphql.SceneFragment) Scene {
	if scene == nil {
		return Scene{}
	}
	people := stashScenePerformers(scene.Performers)
	item := Scene{
		Key:                 "stash:" + scene.ID,
		PrimarySource:       SceneSourceStash,
		SourceSceneID:       scene.ID,
		Title:               stringValue(scene.Title),
		Code:                stringValue(scene.Code),
		Date:                stringValue(scene.Date),
		PerformerCount:      len(people),
		TagCount:            len(scene.Tags),
		Performers:          people,
		Tags:                stashSceneTags(scene.Tags),
		ImageURL:            stashSceneImageURL(scene),
		ImageSource:         SceneSourceStash,
		URL:                 stashSceneURL(scene),
		InLibrary:           true,
		MatchedStashSceneID: scene.ID,
		HasStashSource:      true,
		HasStashBoxSource:   false,
		SourceLabels:        []string{"Stash"},
		StashIDs:            stashSceneIDs(scene.StashIds),
	}
	if scene.Studio != nil {
		item.StudioName = scene.Studio.Name
	}
	return item
}

func stashBoxSceneToPerformerScene(scene *stashboxgraphql.SceneFragment, endpoint string) Scene {
	people := stashBoxScenePerformers(scene.Performers)
	item := Scene{
		Key:               "stashbox:" + metadata.EndpointKey(endpoint) + ":" + scene.ID,
		Film:              metadata.FilmSnapshot(endpoint, scene),
		PrimarySource:     SceneSourceStashBox,
		SourceSceneID:     scene.ID,
		Title:             stringValue(scene.Title),
		Code:              stringValue(scene.Code),
		Date:              stringValue(scene.Date),
		PerformerCount:    len(people),
		TagCount:          len(scene.Tags),
		Performers:        people,
		Tags:              stashBoxSceneTags(scene.Tags),
		ImageURL:          metadata.SceneImageURL(scene),
		ImageSource:       SceneSourceStashBox,
		URL:               metadata.SceneURL(scene),
		InLibrary:         false,
		HasStashSource:    false,
		HasStashBoxSource: true,
		StashBoxSceneID:   scene.ID,
		StashBoxEndpoint:  endpoint,
		SourceLabels:      []string{"StashBox"},
	}
	if scene.Studio != nil {
		item.StudioName = scene.Studio.Name
	}
	return item
}

func stashScenePerformers(items []*stashgraphql.SceneFragment_Performers) []ScenePerson {
	out := make([]ScenePerson, 0, len(items))
	for _, item := range items {
		if item == nil {
			continue
		}
		out = append(out, ScenePerson{ID: item.ID, Name: item.Name})
	}
	return out
}

func stashSceneTags(items []*stashgraphql.SceneFragment_Tags) []SceneTag {
	out := make([]SceneTag, 0, len(items))
	for _, item := range items {
		if item == nil {
			continue
		}
		out = append(out, SceneTag{ID: item.ID, Name: item.Name})
	}
	return out
}

func stashBoxScenePerformers(items []*stashboxgraphql.PerformerAppearanceFragment) []ScenePerson {
	out := make([]ScenePerson, 0, len(items))
	for _, item := range items {
		if item == nil || item.Performer == nil {
			continue
		}
		out = append(out, ScenePerson{ID: item.Performer.ID, Name: item.Performer.Name})
	}
	return out
}

func stashBoxSceneTags(items []*stashboxgraphql.TagFragment) []SceneTag {
	out := make([]SceneTag, 0, len(items))
	for _, item := range items {
		if item == nil {
			continue
		}
		out = append(out, SceneTag{ID: item.ID, Name: item.Name})
	}
	return out
}

func mergeStashBoxIntoStashScene(item *Scene, scene *stashboxgraphql.SceneFragment, endpoint string) {
	if item == nil || scene == nil {
		return
	}
	item.InLibrary = true
	item.MatchedStashSceneID = item.SourceSceneID
	item.HasStashSource = true
	item.HasStashBoxSource = true
	item.StashBoxSceneID = scene.ID
	item.StashBoxEndpoint = endpoint
	item.SourceLabels = []string{"Stash", "StashBox"}
	if item.ImageURL == "" {
		item.ImageURL = metadata.SceneImageURL(scene)
		item.ImageSource = SceneSourceStashBox
	}
	if item.URL == "" {
		item.URL = metadata.SceneURL(scene)
	}
	if item.Title == "" {
		item.Title = stringValue(scene.Title)
	}
	if item.Code == "" {
		item.Code = stringValue(scene.Code)
	}
	if item.Date == "" {
		item.Date = stringValue(scene.Date)
	}
	if item.StudioName == "" && scene.Studio != nil {
		item.StudioName = scene.Studio.Name
	}
}

func stashSceneIDs(items []*stashgraphql.StashIDFragment) []StashSceneID {
	out := make([]StashSceneID, 0, len(items))
	for _, item := range items {
		if item == nil || strings.TrimSpace(item.StashID) == "" {
			continue
		}
		out = append(out, StashSceneID{
			Endpoint: item.Endpoint,
			StashID:  item.StashID,
		})
	}
	return out
}

func performerURLs(performer *stashgraphql.PerformerFragment) []string {
	if performer == nil {
		return nil
	}
	return append([]string(nil), performer.Urls...)
}

func stashSceneImageURL(scene *stashgraphql.SceneFragment) string {
	if scene == nil || scene.Paths.Screenshot == nil {
		return ""
	}
	return *scene.Paths.Screenshot
}

func stashSceneURL(scene *stashgraphql.SceneFragment) string {
	if scene == nil || len(scene.Urls) == 0 {
		return ""
	}
	return scene.Urls[0]
}

func intPointer(value int) *int {
	return &value
}

func stringPointer(value string) *string {
	return &value
}

func sortDirectionPointer(value stashgraphql.SortDirectionEnum) *stashgraphql.SortDirectionEnum {
	return &value
}

func sceneLookupKey(endpoint, stashID string) string {
	endpoint = metadata.NormalizeEndpoint(endpoint)
	stashID = strings.TrimSpace(stashID)
	if endpoint == "" || stashID == "" {
		return ""
	}
	return endpoint + "::" + stashID
}

func (s *Service) attachPerformerSceneUpcoming(ctx context.Context, scenes []Scene) error {
	if err := s.attachPerformerSceneReviews(ctx, scenes); err != nil {
		return err
	}
	if s.upcomingStates == nil {
		return nil
	}
	keys := make([]string, 0, len(scenes))
	for _, scene := range scenes {
		if scene.HasStashBoxSource && !scene.InLibrary {
			keys = append(keys, scene.Key)
		}
	}
	if len(keys) == 0 {
		return nil
	}
	states, err := s.upcomingStates.UpcomingReleaseStates(ctx, keys)
	if err != nil {
		return fmt.Errorf("performer: read upcoming scene states: %w", err)
	}
	for index := range scenes {
		scenes[index].UpcomingState = states[scenes[index].Key]
	}
	return nil
}

func (s *Service) attachPerformerSceneReviews(ctx context.Context, scenes []Scene) error {
	if s.reviewStates == nil {
		return nil
	}
	targets := []film.Snapshot{}
	for _, scene := range scenes {
		if scene.HasStashBoxSource && !scene.InLibrary {
			targets = append(targets, film.Snapshot{Endpoint: scene.StashBoxEndpoint, SceneID: scene.StashBoxSceneID})
		}
	}
	states, err := s.reviewStates.ReviewReleaseStates(ctx, targets)
	if err != nil {
		return err
	}
	for i, scene := range scenes {
		scenes[i].ReviewStatus = states[(film.Snapshot{Endpoint: scene.StashBoxEndpoint, SceneID: scene.StashBoxSceneID}).Key()]
	}
	return nil
}
