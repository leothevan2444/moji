package subscription

import (
	"context"
)

func (s *MemoryStore) LoadCheckRuns(context.Context) ([]CheckRun, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	runs := make([]CheckRun, 0, len(s.checkRuns))
	for _, run := range s.checkRuns {
		runs = append(runs, cloneCheckRun(run))
	}
	sortCheckRuns(runs)
	return runs, nil
}

func (s *MemoryStore) SaveCheckRun(_ context.Context, run CheckRun) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.checkRuns == nil {
		s.checkRuns = map[string]CheckRun{}
	}
	s.checkRuns[run.ID] = cloneCheckRun(run)
	if len(s.checkRuns) > checkHistoryLimit {
		runs := make([]CheckRun, 0, len(s.checkRuns))
		for _, saved := range s.checkRuns {
			runs = append(runs, saved)
		}
		sortCheckRuns(runs)
		scheduledKept := false
		for index, saved := range runs {
			keep := index < checkHistoryLimit || saved.Status == "RUNNING" || (saved.Trigger == "SCHEDULED" && !scheduledKept)
			if saved.Trigger == "SCHEDULED" {
				scheduledKept = true
			}
			if !keep {
				delete(s.checkRuns, saved.ID)
			}
		}
	}
	return nil
}

func (s *SQLiteStore) LoadCheckRuns(ctx context.Context) ([]CheckRun, error) {
	return s.loadTypedCheckRuns(ctx)
}

func (s *SQLiteStore) SaveCheckRun(ctx context.Context, run CheckRun) error {
	return s.saveTypedCheckRun(ctx, run)
}
