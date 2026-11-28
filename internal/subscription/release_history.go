package subscription

import (
	"context"
	"errors"
	"sort"
	"strings"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/releasedate"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

type ReviewTaskLister interface {
	ListTasks(context.Context) ([]*taskruntime.Task, error)
}

func reviewCode(code string) string {
	if value := film.Code(code); value != "" {
		return value
	}
	return strings.ToUpper(strings.TrimSpace(code))
}

func historyTaskMatches(record releaseHistory, task *taskruntime.Task) bool {
	return task != nil && task.Film != nil && task.Film.Key() == historyFilm(record).Key()
}

func historyFilm(record releaseHistory) film.Snapshot {
	endpoint := film.Endpoint(strings.TrimPrefix(record.Source, "stash-box:"))
	id := record.SceneID

	return film.Snapshot{Endpoint: endpoint, SceneID: id, Code: record.Code, Title: record.Title, Date: record.Date}
}

func historyRecordStatus(record RecordedRelease, processed bool) historyStatus {
	if record.TaskID != "" || processed {
		return historyDownloaded
	}
	switch record.Decision {
	case ReleaseDecisionBlocked:
		return historySkipped
	case ReleaseDecisionDownloaded:
		return historyFailed
	default:
		return historyPending
	}
}

func addHistoryPerformer(record *releaseHistory, id, name string) bool {
	for i, actor := range record.Performers {
		if actor.ID == id {
			if name != "" && name != actor.Name {
				record.Performers[i].Name = name
				return true
			}
			return false
		}
	}
	record.Performers = append(record.Performers, ReviewPerformer{ID: id, Name: name})
	return true
}

func (s *Service) historyRecordsLocked(ctx context.Context) (map[string]releaseHistory, error) {
	rows, err := s.history.ListReleaseHistory(ctx)
	if err != nil {
		return nil, err
	}
	records := make(map[string]releaseHistory, len(rows))
	for _, record := range rows {
		records[record.Key] = record
	}
	return records, nil
}

func (s *Service) historyTaskMap(ctx context.Context, targets ...film.Snapshot) (map[string]*taskruntime.Task, error) {
	if len(targets) > 0 {
		if provider, ok := s.reviewTasks.(interface {
			FilmTaskIDs(context.Context, []film.Snapshot) (map[string]string, error)
		}); ok {
			ids, err := provider.FilmTaskIDs(ctx, targets)
			if err != nil {
				return nil, err
			}
			out := map[string]*taskruntime.Task{}
			for _, f := range targets {
				if id := ids[f.Key()]; id != "" {
					target := f
					out[reviewCode(f.Code)] = &taskruntime.Task{ID: id, Code: f.Code, Film: &target}
				}
			}
			return out, nil
		}
	}

	out := make(map[string]*taskruntime.Task)
	if s.reviewTasks == nil {
		return out, nil
	}
	list := s.reviewTasks.ListTasks
	if provider, ok := s.reviewTasks.(interface {
		ListReviewTasks(context.Context) ([]*taskruntime.Task, error)
	}); ok {
		list = provider.ListReviewTasks
	}
	tasks, err := list(ctx)
	if err != nil {
		return nil, err
	}
	for _, task := range tasks {
		if task != nil && task.ID != "" && task.Code != "" {
			out[reviewCode(task.Code)] = task
		}
	}
	return out, nil
}

func (s *Service) reconcileHistoryTasksLocked(ctx context.Context, records map[string]releaseHistory) error {
	tasks, err := s.historyTaskMap(ctx)
	if err != nil {
		return err
	}
	return s.reconcileHistoryTasks(ctx, records, tasks)
}

func (s *Service) reconcileHistoryTasks(ctx context.Context, records map[string]releaseHistory, tasks map[string]*taskruntime.Task) error {
	changed := make([]releaseHistory, 0)
	for key, record := range records {
		if task := tasks[reviewCode(record.Code)]; historyTaskMatches(record, task) && (record.TaskID != task.ID || record.Status != historyDownloaded) {
			record.TaskID, record.Status = task.ID, historyDownloaded
			clearHistoryFailure(&record)
			record.Decision = ReleaseDecisionDownloaded
			records[key] = record
			changed = append(changed, record)
		}
	}
	return s.history.PutReleaseHistory(ctx, changed)
}

func (s *Service) downloadHistoryLocked(ctx context.Context, record *releaseHistory, applyPolicy ...bool) error {
	tasks, err := s.historyTaskMap(ctx, historyFilm(*record))
	if err != nil {
		return err
	}
	if tasks[reviewCode(record.Code)] != nil {
		return s.queueHistoryTaskLocked(ctx, record, tasks)
	}
	sceneID := record.SceneID

	record.SceneID = sceneID
	inLibrary, err := s.stashSceneExistsForRelease(ctx, Release{Key: record.Key, Source: record.Source, SceneID: sceneID})
	if err != nil {
		return err
	}
	if inLibrary {
		record.Status = historyInLibrary
		record.Error = ""
		return nil
	}
	if record.Film == nil && record.SceneID != "" {
		client, ok := s.metadata.Get(strings.TrimPrefix(record.Source, "stash-box:"))
		if !ok {
			return errors.New("subscription: release metadata source unavailable")
		}
		scene, err := client.FindSceneByID(ctx, record.SceneID)
		if err != nil {
			return err
		}
		if scene == nil {
			return errors.New("subscription: release metadata not found")
		}
		record.Date = stringValue(scene.Date)
		record.Film = metadata.FilmSnapshot(strings.TrimPrefix(record.Source, "stash-box:"), scene)
		record.Code = stringValue(scene.Code)
		record.Title = stringValue(scene.Title)
		if len(applyPolicy) > 0 && applyPolicy[0] {
			evaluation, _ := evaluateReleasePolicy(s.currentReleasePolicy(), s.now(), nil, scene)
			record.Classification, record.PerformerCount, record.PerformerNames = evaluation.Classification, evaluation.PerformerCount, evaluation.PerformerNames
			record.Decision, record.DecisionReason = evaluation.Decision, evaluation.DecisionReason
			if record.Decision != ReleaseDecisionDownloaded {
				record.Status = historyRecordStatus(record.RecordedRelease, false)
				clearHistoryFailure(record)
				return nil
			}
		}
		if err := releasedate.Check(record.Date, s.now(), s.timezone()); err == releasedate.ErrNotReleased {
			return err
		}
	}
	return s.queueHistoryTaskLocked(ctx, record, tasks)
}

// Both callers have checked library membership before requesting a task.
func (s *Service) queueHistoryTaskLocked(ctx context.Context, record *releaseHistory, tasks map[string]*taskruntime.Task) error {
	if err := releasedate.Check(record.Date, s.now(), s.timezone()); err == releasedate.ErrNotReleased {
		return err
	}

	if strings.TrimSpace(record.Code) == "" {
		return errors.New("subscription: release code is missing")
	}
	if task := tasks[reviewCode(record.Code)]; task != nil {
		if !historyTaskMatches(*record, task) {
			return taskruntime.ErrDuplicateCodeTask
		}
		record.TaskID = task.ID
		record.Status = historyDownloaded
		record.Error = ""
		return nil
	}
	if s.taskCreator == nil {
		return errors.New("subscription: task creation is not configured")
	}
	target := historyFilm(*record)
	if record.Film != nil {
		target = record.Film.Clone()
	}
	task, err := s.taskCreator.QueueSubscriptionRelease(ctx, target)
	if task != nil {
		tasks[reviewCode(record.Code)] = task
		record.TaskID = task.ID
		record.Status = historyDownloaded
		record.Decision = ReleaseDecisionDownloaded
		record.Error = ""
		return nil
	}
	if errors.Is(err, taskruntime.ErrDuplicateLibraryCode) {
		record.Status = historyInLibrary
		record.Error = ""
		return nil
	}
	if errors.Is(err, taskruntime.ErrDuplicateCodeTask) {
		currentTasks, listErr := s.historyTaskMap(ctx, historyFilm(*record))
		if listErr != nil {
			return listErr
		}
		if existing := currentTasks[reviewCode(record.Code)]; historyTaskMatches(*record, existing) {
			tasks[reviewCode(record.Code)] = existing
			record.TaskID = existing.ID
			record.Status = historyDownloaded
			record.Error = ""
			return nil
		}
	}
	if err == nil {
		err = errors.New("subscription: task creation returned no task")
	}
	return err
}

func applyHistorySummary(item *SubscribedPerformer, records map[string]releaseHistory) {
	item.ReviewReleaseCount = 0
	item.PendingReleaseCount = 0
	item.ProcessedReleaseCount = 0
	recent := make([]RecordedRelease, 0)
	for _, record := range records {
		for _, actor := range record.Performers {
			if actor.ID == item.Performer.ID {

				if record.Status == historyDownloaded || record.Status == historyInLibrary {
					item.ProcessedReleaseCount++
				} else if record.Status == historyFailed {
					item.PendingReleaseCount++
				}
				recent = append(recent, record.RecordedRelease)
				break
			}
		}
	}
	sort.Slice(recent, func(i, j int) bool {
		if recent[i].SeenAt.Equal(recent[j].SeenAt) {
			return recent[i].Key < recent[j].Key
		}
		return recent[i].SeenAt.After(recent[j].SeenAt)
	})
	item.RecentReleases = trimRecordedReleases(recent, 10)
}

func (s *Service) applyStoredHistorySummary(ctx context.Context, item *SubscribedPerformer) {
	rows, err := s.history.ListReleaseHistory(ctx)
	if err != nil {
		return
	}
	records := make(map[string]releaseHistory, len(rows))
	for _, row := range rows {
		records[row.Key] = row
	}
	if len(records) > 0 {
		applyHistorySummary(item, records)
	}
}

func (s *Service) historyPerformerSnapshots(ctx context.Context, records map[string]releaseHistory) []SubscribedPerformer {
	actors, err := s.stash.AllPerformers(ctx)
	if err != nil {
		return nil
	}
	out := make([]SubscribedPerformer, 0)
	for _, actor := range actors {
		item := performerFromStash(actor, s.customFieldKey)
		item.ImagePath = s.proxyStashImage(ctx, item.ImagePath)
		if !item.Subscribed {
			continue
		}
		state, err := s.store.Get(ctx, item.ID)
		if err != nil {
			continue
		}
		snapshot := buildSubscribedPerformer(item, state)
		applyHistorySummary(&snapshot, records)
		s.applyStoredReviewSummary(ctx, &snapshot)
		out = append(out, snapshot)
	}
	return out
}
