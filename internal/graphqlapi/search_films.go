package graphqlapi

import (
	"context"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/performer"
	localsearch "github.com/leothevan2444/moji/internal/search"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashgql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

func (r *queryResolver) searchActors(ctx context.Context, q string) ([]localsearch.Actor, error) {
	if r.LibrarySearch == nil {
		return nil, nil
	}
	page, size := 1, 50
	lookup, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	result, err := r.LibrarySearch.SearchLibraryPerformers(lookup, stashgql.FindFilterType{Q: &q, Page: &page, PerPage: &size})
	if err != nil {
		return nil, err
	}
	out := []localsearch.Actor{}
	for _, a := range result.FindPerformers.Performers {
		out = append(out, localsearch.Actor{LocalID: a.ID, Name: a.Name})
		for _, ref := range a.StashIds {
			if ref != nil {
				out = append(out, localsearch.Actor{Endpoint: film.Endpoint(ref.Endpoint), ID: ref.StashID})
			}
		}
	}
	return out, nil
}
func taskCoverURL(taskID string) string {
	if taskID == "" {
		return ""
	}
	return "/api/tasks/" + url.PathEscape(taskID) + "/cover"
}

func searchFilmItem(f localsearch.Film) *model.LocalSearchItem {
	target := f.Identity()
	image := nilIfEmpty(f.Image)
	if f.TaskID != "" {
		image = nilIfEmpty(taskCoverURL(f.TaskID))
	}
	item := &model.LocalSearchItem{ID: "film:" + target.Key(), Identities: []string{target.Key()}, Code: nilIfEmpty(f.Code), Title: f.Title, Date: nilIfEmpty(f.Date), Performers: f.Performers(), Image: image, ReviewKey: nilIfEmpty(f.ReviewKey), ReviewStatus: nilIfEmpty(f.ReviewStatus), UpcomingKey: nilIfEmpty(f.UpcomingKey), UpcomingState: nilIfEmpty(f.UpcomingState)}
	if f.TaskID != "" {
		item.TaskHref = nilIfEmpty("/tasks/" + url.PathEscape(f.TaskID))
		item.Href = *item.TaskHref
	}
	return item
}
func (r *queryResolver) localFilms(ctx context.Context, q string, page, size int) (*model.LocalSearchPage, error) {
	out := &model.LocalSearchPage{Items: []*model.LocalSearchItem{}, Issues: []string{}, Page: page, PageSize: size}
	if r.LocalSearchReader == nil {
		return out, nil
	}
	actors, err := r.searchActors(ctx, q)
	if err != nil {
		out.Issues = append(out.Issues, "PERFORMERS")
	}
	found, err := r.LocalSearchReader.Films(ctx, q, actors, page, size)
	if err != nil {
		return nil, err
	}
	out.Total = found.Total
	targets := []film.Snapshot{}
	for _, f := range found.Items {
		item := searchFilmItem(f)
		if f.TaskID == "" && item.Image != nil && !strings.HasPrefix(*item.Image, "/api/") && r.SearchFilmImage != nil {
			item.Image = nilIfEmpty(r.SearchFilmImage(ctx, f.Endpoint, *item.Image))
		}
		out.Items = append(out.Items, item)
		targets = append(targets, f.Identity())
	}
	out.Issues = append(out.Issues, r.enrichSearchFilms(ctx, out.Items, targets, true)...)
	return out, nil
}

// Enrich only the requested page. Never infer library membership from task
// completion or attach a torrent by a similar name/code.
func (r *queryResolver) enrichSearchFilms(ctx context.Context, items []*model.LocalSearchItem, targets []film.Snapshot, library bool) []string {
	issues := []string{}
	if len(items) == 0 {
		return issues
	}
	if r.LocalSearchReader != nil {
		records, err := r.LocalSearchReader.Lookup(ctx, targets)
		if err != nil {
			issues = append(issues, "FILMS")
		} else {
			byKey := map[string]localsearch.Film{}
			for _, v := range records {
				byKey[v.Identity().Key()] = v
			}
			for _, item := range items {
				for _, key := range item.Identities {
					if f, ok := byKey[key]; ok {
						links := searchFilmItem(f)
						item.TaskHref = links.TaskHref
						if item.Image == nil && links.Image != nil {
							item.Image = links.Image
						}
						item.ReviewKey = links.ReviewKey
						item.ReviewStatus = links.ReviewStatus
						item.UpcomingKey = links.UpcomingKey
						item.UpcomingState = links.UpcomingState
					}
				}
			}
		}
	}
	taskID := func(href string) string { v, _ := url.PathUnescape(strings.TrimPrefix(href, "/tasks/")); return v }
	ids := []string{}
	for _, item := range items {
		if item.TaskHref != nil {
			ids = append(ids, taskID(*item.TaskHref))
		}
	}
	if len(ids) > 0 {
		runtime, err := r.workspaceRuntime()
		if err != nil {
			issues = append(issues, "TASKS")
		} else if runtime != nil {
			page, err := runtime.TaskPage(ctx, taskruntime.TaskPageInput{IDs: ids, PageSize: 50})
			if err != nil {
				issues = append(issues, "TASKS")
			} else {
				byID := map[string]*model.TaskSummary{}
				for _, t := range taskSummaryModels(page.Items) {
					byID[t.ID] = t
				}
				for _, item := range items {
					if item.TaskHref != nil {
						item.Task = byID[taskID(*item.TaskHref)]
					}
				}
			}
		}
	}
	if library && r.SceneLibrary != nil {
		grouped := map[string][]string{}
		for _, f := range targets {
			grouped[f.Endpoint] = append(grouped[f.Endpoint], f.SceneID)
		}
		foundByKey := map[string]string{}
		for endpoint, ids := range grouped {
			found, err := r.SceneLibrary.SceneLibraryIDs(ctx, endpoint, ids)
			if err != nil {
				issues = append(issues, "SCENES")
				continue
			}
			for id, local := range found {
				foundByKey[(film.Snapshot{Endpoint: endpoint, SceneID: id}).Key()] = local
			}
		}
		for _, item := range items {
			for _, key := range item.Identities {
				if local := foundByKey[key]; local != "" {
					href, err := r.searchSceneURL(local)
					if err != nil {
						issues = append(issues, "SCENES")
					} else {
						item.StashHref = &href
						item.Identities = append(item.Identities, "stash:"+local)
					}
				}
			}
		}
	}
	if r.Resolver.Downloader != nil && len(ids) > 0 {
		snapshot, err := r.Resolver.Downloader.Snapshot(ctx)
		checked, _ := time.Parse(time.RFC3339, snapshot.CheckedAt)
		if err != nil || !snapshot.Connected || checked.IsZero() || time.Since(checked) > 15*time.Second {
			issues = append(issues, "DOWNLOADS")
		} else {
			for _, item := range items {
				if item.TaskHref == nil {
					continue
				}
				for _, t := range snapshot.Torrents {
					if t.Present && taskruntime.HasManagedTorrentTag(t.Tags) && !t.AssociationConflict && t.TaskID == taskID(*item.TaskHref) {
						item.TorrentHref = nilIfEmpty("/?" + url.Values{"torrent": {t.Hash}}.Encode())
						item.State = &t.State
						item.Progress = &t.Progress
					}
				}
			}
		}
	}
	for _, item := range items {
		if item.StashHref != nil {
			item.Href = *item.StashHref
			item.External = true
		} else if item.TaskHref != nil {
			item.Href = *item.TaskHref
		}
	}
	return issues
}
func (r *queryResolver) searchedTasks(ctx context.Context, q string, page, size int) (*model.LocalSearchPage, error) {
	actors, actorErr := r.searchActors(ctx, q)
	ids, total, err := r.LocalSearchReader.Tasks(ctx, q, actors, page, size)
	if err != nil {
		return nil, err
	}
	out := &model.LocalSearchPage{Items: []*model.LocalSearchItem{}, Issues: []string{}, Total: total, Page: page, PageSize: size}
	if actorErr != nil {
		out.Issues = append(out.Issues, "PERFORMERS")
	}
	if len(ids) == 0 {
		return out, nil
	}
	runtime, err := r.workspaceRuntime()
	if err != nil {
		return nil, err
	}
	if runtime == nil {
		return out, nil
	}
	selected, err := runtime.TaskPage(ctx, taskruntime.TaskPageInput{IDs: ids, PageSize: size})
	if err != nil {
		return nil, err
	}
	byID := map[string]*model.TaskSummary{}
	for _, t := range taskSummaryModels(selected.Items) {
		byID[t.ID] = t
	}
	for _, id := range ids {
		if t := byID[id]; t != nil {
			out.Items = append(out.Items, &model.LocalSearchItem{ID: id, Title: t.Code, Image: nilIfEmpty(taskCoverURL(id)), Href: "/tasks/" + url.PathEscape(id), Task: t, Identities: []string{}, Performers: []string{}})
		}
	}
	return out, nil
}
func rankSearchItems(items []*model.LocalSearchItem, q string) {
	q = strings.ToLower(q)
	rank := func(v *model.LocalSearchItem) int {
		if strings.EqualFold(v.ID, q) || strings.EqualFold(v.Title, q) || (v.Code != nil && strings.EqualFold(*v.Code, q)) {
			return 0
		}
		return 1
	}
	sort.SliceStable(items, func(i, j int) bool { return rank(items[i]) < rank(items[j]) })
}
func actorSubscribed(fields map[string]any) *bool {
	v := performer.IsSubscribed(fields, performer.DefaultCustomFieldKey)
	return &v
}
