package graphqlapi

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashgql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

type localSearchError struct{ cause error }

func (e *localSearchError) Error() string { return "local search unavailable: " + e.cause.Error() }
func (e *localSearchError) Unwrap() error { return e.cause }

func (r *queryResolver) searchLocal(ctx context.Context, query string, source model.LocalSearchSource, page, size *int) (*model.LocalSearchPage, error) {
	query = strings.TrimSpace(query)
	if utf8.RuneCountInString(query) > 200 {
		return nil, errors.New("search query is too long")
	}
	p, n := 1, 12
	if page != nil {
		p = *page
	}
	if size != nil {
		n = *size
	}
	if p < 1 || p > 10000 || n < 1 || n > 50 {
		return nil, errors.New("invalid search page")
	}
	out := &model.LocalSearchPage{Items: []*model.LocalSearchItem{}, Page: p, PageSize: n}
	if query == "" {
		return out, nil
	}
	ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	switch source {
	case model.LocalSearchSourceTasks:
		runtime, err := r.workspaceRuntime()
		if err != nil {
			return nil, err
		}
		if runtime == nil {
			return nil, errors.New("task runtime is not configured")
		}
		result, err := runtime.TaskPage(ctx, taskruntime.TaskPageInput{Search: query, Page: p, PageSize: n, Sort: "CREATED", Direction: "DESC"})
		if err != nil {
			return nil, err
		}
		out.Total = result.TotalCount
		for _, t := range taskSummaryModels(result.Items) {
			out.Items = append(out.Items, &model.LocalSearchItem{ID: t.ID, Title: t.Code, Href: "/tasks/" + url.PathEscape(t.ID), Task: t})
		}
	case model.LocalSearchSourceDownloads:
		if r.Resolver.Downloader == nil {
			return nil, errors.New("qBittorrent client is not configured")
		}
		snapshot, err := r.Resolver.Downloader.Snapshot(ctx)
		if err != nil {
			return nil, err
		}
		checked, _ := time.Parse(time.RFC3339, snapshot.CheckedAt)
		if !snapshot.Connected || checked.IsZero() || time.Since(checked) > 15*time.Second {
			return nil, errors.New("download status is unavailable")
		}
		for _, t := range snapshot.Torrents {
			if !t.Present || !taskruntime.HasManagedTorrentTag(t.Tags) || !strings.Contains(strings.ToLower(t.Name+" "+t.Hash+" "+t.TaskCode), strings.ToLower(query)) {
				continue
			}
			position := out.Total
			out.Total++
			if position < (p-1)*n || position >= p*n {
				continue
			}
			out.Items = append(out.Items, &model.LocalSearchItem{ID: t.Hash, Title: t.Name, Detail: t.TaskCode, Href: "/?" + url.Values{"torrent": {t.Hash}}.Encode(), State: &t.State, Progress: &t.Progress})
		}
	case model.LocalSearchSourceScenes, model.LocalSearchSourcePerformers:
		if r.LibrarySearch == nil {
			return nil, errors.New("Stash is not configured")
		}
		filter := stashgql.FindFilterType{Q: &query, Page: &p, PerPage: &n, Sort: searchString("id"), Direction: searchDirection()}
		if source == model.LocalSearchSourceScenes {
			result, err := r.LibrarySearch.SearchLibraryScenes(ctx, filter)
			if err != nil {
				return nil, err
			}
			out.Total = result.FindScenes.Count
			for _, s := range result.FindScenes.Scenes {
				title := searchValue(s.Title)
				if title == "" {
					title = searchValue(s.Code)
				}
				if title == "" {
					title = s.ID
				}
				details := []string{}
				for _, value := range []string{searchValue(s.Code), searchValue(s.Date)} {
					if value != "" {
						details = append(details, value)
					}
				}
				for _, a := range s.Performers {
					details = append(details, a.Name)
				}
				href, err := r.searchSceneURL(s.ID)
				if err != nil {
					return nil, err
				}
				out.Items = append(out.Items, &model.LocalSearchItem{ID: s.ID, Title: title, Detail: strings.Join(details, " · "), Image: r.searchImage(ctx, s.Paths.Screenshot), Href: href, External: true})
			}
		} else {
			result, err := r.LibrarySearch.SearchLibraryPerformers(ctx, filter)
			if err != nil {
				return nil, err
			}
			out.Total = result.FindPerformers.Count
			for _, a := range result.FindPerformers.Performers {
				out.Items = append(out.Items, &model.LocalSearchItem{ID: a.ID, Title: a.Name, Image: r.searchImage(ctx, a.ImagePath), Href: "/performers/" + url.PathEscape(a.ID)})
			}
		}
	default:
		return nil, errors.New("invalid search source")
	}
	return out, nil
}

func searchValue(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}
func searchString(v string) *string                { return &v }
func searchDirection() *stashgql.SortDirectionEnum { v := stashgql.SortDirectionEnumDesc; return &v }
func (r *queryResolver) searchImage(ctx context.Context, raw *string) *string {
	if raw == nil || *raw == "" || r.LibrarySearchImage == nil {
		return nil
	}
	return nilIfEmpty(r.LibrarySearchImage(ctx, *raw))
}
func (r *queryResolver) searchSceneURL(id string) (string, error) {
	settings := r.RuntimeSettings
	if r.SettingsEditor != nil {
		settings = r.SettingsEditor.Snapshot()
	}
	if settings != nil {
		if href := stashTaskSceneURL(settings.Stash.URL, id); href != nil {
			return *href, nil
		}
	}
	return "", errors.New("Stash address is unavailable")
}
