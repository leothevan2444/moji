package graphqlapi

import (
	"context"
	"fmt"

	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/subscription"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

type performerLinkBatchResolver interface {
	ResolvePerformerLinksBatch(context.Context, [][]string) [][]subscription.PerformerLink
}

func plainPerformerLinks(names []string) []*model.PerformerLink {
	out := make([]*model.PerformerLink, 0, len(names))
	for _, name := range names {
		if name != "" {
			out = append(out, &model.PerformerLink{Name: name})
		}
	}
	return out
}

func (r *Resolver) stashBaseURL() string {
	if r.SettingsEditor != nil {
		if snap := r.SettingsEditor.Snapshot(); snap != nil {
			return snap.Stash.URL
		}
	}
	if r.RuntimeSettings != nil {
		return r.RuntimeSettings.Stash.URL
	}
	return ""
}

func (r *queryResolver) enrichTaskDetail(ctx context.Context, item *model.Task) *model.Task {
	if item == nil {
		return nil
	}
	populateTaskStashSceneURL(item, r.stashBaseURL())
	if resolver, ok := r.PerformerSubscription.(performerLinkBatchResolver); ok && item.Film != nil && len(item.Film.Performers) > 0 {
		resolved := resolver.ResolvePerformerLinksBatch(ctx, [][]string{item.Film.Performers})
		if len(resolved) == 1 {
			item.PerformerLinks = performerLinksToModel(resolved[0])
		}
	}
	return item
}

func (r *queryResolver) enrichTaskSummaries(ctx context.Context, items []*model.TaskSummary) []*model.TaskSummary {
	if len(items) == 0 {
		return items
	}
	stashURL := r.stashBaseURL()
	nameLists := make([][]string, len(items))
	for i, item := range items {
		populateTaskSummaryStashSceneURL(item, stashURL)
		nameLists[i] = item.PerformerNames
	}
	if resolver, ok := r.PerformerSubscription.(performerLinkBatchResolver); ok {
		resolved := resolver.ResolvePerformerLinksBatch(ctx, nameLists)
		for i := range items {
			if i < len(resolved) {
				items[i].PerformerLinks = performerLinksToModel(resolved[i])
			}
		}
	}
	return items
}

func taskVersion(t *taskruntime.Task) string {
	return fmt.Sprintf("%020d:%020d", t.Revision, t.UpdatedAt.UnixNano())
}
func taskSummaryToModel(t *taskruntime.Task) *model.TaskSummary {
	if t == nil {
		return nil
	}
	source := t.Source
	if source == "" {
		source = taskruntime.TaskSourceManual
	}
	sceneID := ""
	if ids := t.StashSceneIDs(); len(ids) > 0 {
		sceneID = ids[0]
	}
	message := []rune(t.StageErrorMessage)
	if len(message) > 512 {
		message = append(message[:512], '…')
	}
	return &model.TaskSummary{
		StashSceneID:          nilIfEmpty(sceneID),
		ID:                    t.ID,
		Version:               taskVersion(t),
		Revision:              t.Revision,
		Source:                model.TaskSource(source),
		Code:                  t.Code,
		Stage:                 model.TaskStage(t.Stage),
		StageStatus:           model.TaskStageStatus(t.StageStatus),
		StageLabel:            t.StageLabel,
		StageStatusLabel:      t.StageStatusLabel,
		StageErrorCode:        nilIfEmpty(t.StageErrorCode),
		StageErrorMessage:     nilIfEmpty(string(message)),
		TorrentName:           nilIfEmpty(t.TorrentName),
		FilmTitle:             nilIfEmpty(t.FilmTitle()),
		PerformerNames:        nonNilStrings(t.FilmPerformerNames()),
		PerformerLinks:        plainPerformerLinks(t.FilmPerformerNames()),
		ReleaseDate:           nilIfEmpty(t.FilmReleaseDate()),
		Progress:              t.Progress,
		QbittorrentState:      nilIfEmpty(t.QBittorrentState),
		StallSeconds:          t.StallSeconds,
		StallCounting:         t.StallCounting,
		DeadScore:             t.DeadScore,
		DeadReasons:           nonNilStrings(t.DeadReasons),
		StashIngestPhase:      nilIfEmpty(t.StashIngestPhase),
		SourcingNextCheckAt:   formatOptionalTime(t.SourcingNextCheckAt),
		SourcingLastCheckedAt: formatOptionalTime(t.SourcingLastCheckedAt),
		SourcingCompletedAt:   formatOptionalTime(t.SourcingCompletedAt),
		DownloadCompletedAt:   formatOptionalTime(t.DownloadCompletedAt),
		IngestCompletedAt:     formatOptionalTime(t.IngestCompletedAt),
		LastProgressAt:        formatOptionalTime(t.LastProgressAt),
		CreatedAt:             formatTime(t.CreatedAt),
		UpdatedAt:             formatTime(t.UpdatedAt),
	}
}
func taskSummaryModels(tasks []*taskruntime.Task) []*model.TaskSummary {
	out := make([]*model.TaskSummary, 0, len(tasks))
	for _, t := range tasks {
		out = append(out, taskSummaryToModel(t))
	}
	return out
}
func workspaceStatsToModel(s taskruntime.TaskStats) *model.DashboardStats {
	return &model.DashboardStats{
		Total:        s.Total,
		Active:       s.Active,
		Completed:    s.Completed,
		Downloading:  s.Downloading,
		PendingScans: s.PendingScans,
		Failed:       s.Failed,
		Attention:    s.Attention,
		Waiting:      s.Waiting,
	}
}

type taskWorkspaceRuntime interface {
	TaskPage(context.Context, taskruntime.TaskPageInput) (taskruntime.TaskPage, error)
	AttentionQueue(context.Context) (taskruntime.TaskPage, error)
	HomeTaskSnapshot(context.Context) (taskruntime.HomeTaskSnapshot, error)
}

func (r *queryResolver) workspaceRuntime() (taskWorkspaceRuntime, error) {
	if r.TaskRuntime == nil {
		return nil, nil
	}
	p, ok := r.TaskRuntime.(taskWorkspaceRuntime)
	if !ok {
		return nil, fmt.Errorf("task workspace unavailable")
	}
	return p, nil
}
