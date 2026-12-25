package graphqlapi

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	localsearch "github.com/leothevan2444/moji/internal/search"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

func (r *queryResolver) searchedWork(ctx context.Context, query string, page, size int) (*model.LocalSearchPage, error) {
	if r.LocalSearchReader == nil {
		return nil, errors.New("search storage unavailable")
	}
	out := &model.LocalSearchPage{Items: []*model.LocalSearchItem{}, Issues: []string{}, Page: page, PageSize: size}
	observations := []localsearch.Torrent{}
	if r.Resolver.Downloader != nil {
		snapshot, err := r.Resolver.Downloader.Snapshot(ctx)
		checked, _ := time.Parse(time.RFC3339, snapshot.CheckedAt)
		if err != nil || !snapshot.Connected || checked.IsZero() || time.Since(checked) > 15*time.Second {
			out.Issues = append(out.Issues, "DOWNLOADS")
		} else {
			for _, torrent := range snapshot.Torrents {
				if torrent.Present && taskruntime.HasManagedTorrentTag(torrent.Tags) {
					observations = append(observations, localsearch.Torrent{Hash: torrent.Hash, Name: torrent.Name, State: torrent.State, Progress: torrent.Progress, Conflict: torrent.AssociationConflict})
				}
			}
		}
	}
	actors, err := r.searchActors(ctx, query)
	if err != nil {
		out.Issues = append(out.Issues, "PERFORMERS")
	}
	result, err := r.LocalSearchReader.Work(ctx, query, actors, observations, page, size)
	if err != nil {
		return nil, err
	}
	out.Total = result.Total
	ids := []string{}
	for _, item := range result.Items {
		if item.TaskID != "" {
			ids = append(ids, item.TaskID)
		}
	}
	tasks := map[string]*model.TaskSummary{}
	if len(ids) > 0 {
		runtime, err := r.workspaceRuntime()
		if err != nil || runtime == nil {
			out.Issues = append(out.Issues, "TASKS")
		} else {
			selected, err := runtime.TaskPage(ctx, taskruntime.TaskPageInput{IDs: ids, PageSize: size})
			if err != nil {
				out.Issues = append(out.Issues, "TASKS")
			} else {
				for _, task := range taskSummaryModels(selected.Items) {
					tasks[task.ID] = task
				}
			}
		}
	}
	for _, row := range result.Items {
		item := &model.LocalSearchItem{ID: row.Key, Title: row.Code, Identities: []string{}, Performers: []string{}, TorrentName: nilIfEmpty(row.Name), AssociationConflict: row.Conflict}
		if row.Hash != "" {
			item.TorrentHref = nilIfEmpty("/?" + url.Values{"torrent": {row.Hash}}.Encode())
			item.Href = *item.TorrentHref
			item.State = &row.State
			item.Progress = &row.Progress
		}
		if row.TaskID != "" {
			item.TaskHref = nilIfEmpty("/tasks/" + url.PathEscape(row.TaskID))
			item.Href = *item.TaskHref
			item.Image = nilIfEmpty(taskCoverURL(row.TaskID))
			item.Task = tasks[row.TaskID]
			if row.TorrentMatched {
				item.Detail = row.Name
			}
			if item.Title == "" {
				item.Title = row.TaskID
			}
		} else {
			item.Title = row.Name
		}
		out.Items = append(out.Items, item)
	}
	return out, nil
}
