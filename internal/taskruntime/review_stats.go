package taskruntime

import (
	"context"
	"database/sql"
	"fmt"
	"slices"
	"time"
)

type TaskReviewDay struct {
	Date         string
	Manual       int
	Search       int
	Subscription int
	Bytes        float64
}

type DurationStat struct {
	SampleCount   int
	MedianSeconds float64
	P90Seconds    float64
}

type TaskDurationReview struct {
	Total       *DurationStat
	Sourcing    *DurationStat
	Downloading *DurationStat
	Delivering  *DurationStat
}

type TaskBlockedReason struct {
	Stage string
	Code  string
	Count int
}

type TaskWaitingReview struct {
	Count      int
	UnderDay   int
	UnderWeek  int
	UnderMonth int
	OverMonth  int
}

type TaskReview struct {
	RangeStartedAt        time.Time
	RangeEndedAt          time.Time
	Timezone              string
	Days                  []TaskReviewDay
	DeliveredCount        int
	DeliveredBytes        float64
	Durations             TaskDurationReview
	SubscriptionCompleted int
	SubscriptionAutomatic int
	BlockedReasons        []TaskBlockedReason
	Waiting               TaskWaitingReview
}

type taskReviewStore interface {
	TaskReview(ctx context.Context, start, end, now time.Time, loc *time.Location, days int) (TaskReview, error)
}

func (s *Service) TaskReview(ctx context.Context, days int, now time.Time, loc *time.Location) (TaskReview, error) {
	if loc == nil {
		loc = time.UTC
	}
	localNow := now.In(loc)
	y, m, d := localNow.Date()
	start := time.Date(y, m, d-(days-1), 0, 0, 0, 0, loc)
	end := localNow
	if store, ok := s.store.(taskReviewStore); ok {
		review, err := store.TaskReview(ctx, start, end, now, loc, days)
		if err != nil {
			return TaskReview{}, err
		}
		review.Timezone = loc.String()
		return review, nil
	}
	return TaskReview{}, fmt.Errorf("task store does not support review statistics")
}

func (s *EventingTaskStore) TaskReview(ctx context.Context, start, end, now time.Time, loc *time.Location, days int) (TaskReview, error) {
	if store, ok := s.store.(taskReviewStore); ok {
		return store.TaskReview(ctx, start, end, now, loc, days)
	}
	return TaskReview{}, fmt.Errorf("task store does not support review statistics")
}

func (s *RelationalTaskStore) TaskReview(ctx context.Context, start, end, now time.Time, loc *time.Location, days int) (TaskReview, error) {
	out := newEmptyTaskReview(start, end, loc, days)
	dayIndex := make(map[string]int, len(out.Days))
	for i, day := range out.Days {
		dayIndex[day.Date] = i
	}

	tx, err := s.core.Reader.BeginTxx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return TaskReview{}, err
	}
	defer tx.Rollback()

	type completedRow struct {
		Source              string         `db:"source"`
		SourcingMode        string         `db:"sourcing_mode"`
		CreatedAt           string         `db:"created_at"`
		SourcingCompletedAt sql.NullString `db:"sourcing_completed_at"`
		DownloadCompletedAt sql.NullString `db:"download_completed_at"`
		IngestCompletedAt   string         `db:"ingest_completed_at"`
		Bytes               int64          `db:"bytes"`
	}
	var completedRows []completedRow
	err = tx.SelectContext(ctx, &completedRows, `SELECT t.source, t.sourcing_mode, t.created_at,
 k.sourcing_completed_at, k.download_completed_at, k.ingest_completed_at,
 CASE
  WHEN EXISTS(SELECT 1 FROM task_file_plans p WHERE p.task_id=t.id)
  THEN COALESCE((SELECT SUM(f.size) FROM task_files f WHERE f.task_id=t.id AND f.selected=1 AND f.kind IN ('MAIN','SUBTITLE')), 0)
  ELSE COALESCE(c.size, 0)
 END AS bytes
FROM tasks t
JOIN task_checkpoints k ON k.task_id=t.id
LEFT JOIN task_candidates c ON c.task_id=t.id
WHERE t.stage='COMPLETED'
 AND k.ingest_completed_at IS NOT NULL
 AND julianday(k.ingest_completed_at) BETWEEN julianday(?) AND julianday(?)`,
		start.UTC().Format(time.RFC3339Nano), end.UTC().Format(time.RFC3339Nano))
	if err != nil {
		return TaskReview{}, err
	}

	var totalDurs, sourcingDurs, downloadingDurs, deliveringDurs []float64
	for _, row := range completedRows {
		ingestAt, err := parseSQLiteTimestamp(row.IngestCompletedAt)
		if err != nil {
			return TaskReview{}, err
		}
		createdAt, err := parseSQLiteTimestamp(row.CreatedAt)
		if err != nil {
			return TaskReview{}, err
		}
		sourcingAt, err := parseOptionalSQLiteTimestamp(row.SourcingCompletedAt)
		if err != nil {
			return TaskReview{}, err
		}
		downloadAt, err := parseOptionalSQLiteTimestamp(row.DownloadCompletedAt)
		if err != nil {
			return TaskReview{}, err
		}

		sizeBytes := float64(max(int64(0), row.Bytes))
		dateKey := ingestAt.In(loc).Format("2006-01-02")
		if idx, ok := dayIndex[dateKey]; ok {
			switch TaskSource(row.Source) {
			case TaskSourceManual:
				out.Days[idx].Manual++
			case TaskSourceSearch:
				out.Days[idx].Search++
			case TaskSourceSubscription:
				out.Days[idx].Subscription++
			}
			out.Days[idx].Bytes += sizeBytes
		}
		out.DeliveredCount++
		out.DeliveredBytes += sizeBytes
		if TaskSource(row.Source) == TaskSourceSubscription {
			out.SubscriptionCompleted++
			if row.SourcingMode == "AUTO" {
				out.SubscriptionAutomatic++
			}
		}
		if d := ingestAt.Sub(createdAt).Seconds(); d >= 0 {
			totalDurs = append(totalDurs, d)
		}
		if sourcingAt != nil {
			if d := sourcingAt.Sub(createdAt).Seconds(); d >= 0 {
				sourcingDurs = append(sourcingDurs, d)
			}
		}
		if sourcingAt != nil && downloadAt != nil {
			if d := downloadAt.Sub(*sourcingAt).Seconds(); d >= 0 {
				downloadingDurs = append(downloadingDurs, d)
			}
		}
		if downloadAt != nil {
			if d := ingestAt.Sub(*downloadAt).Seconds(); d >= 0 {
				deliveringDurs = append(deliveringDurs, d)
			}
		}
	}

	out.Durations = TaskDurationReview{
		Total:       summarizeDurations(totalDurs),
		Sourcing:    summarizeDurations(sourcingDurs),
		Downloading: summarizeDurations(downloadingDurs),
		Delivering:  summarizeDurations(deliveringDurs),
	}

	type blockedRow struct {
		Stage string `db:"stage"`
		Code  string `db:"code"`
		Count int    `db:"count"`
	}
	var blockedRows []blockedRow
	err = tx.SelectContext(ctx, &blockedRows, `SELECT stage, COALESCE(stage_error_code,'') AS code, COUNT(*) AS count
FROM tasks
WHERE stage!='COMPLETED' AND stage_status='BLOCKED'
GROUP BY stage, COALESCE(stage_error_code,'')
ORDER BY count DESC, stage ASC, code ASC`)
	if err != nil {
		return TaskReview{}, err
	}
	for _, row := range blockedRows {
		out.BlockedReasons = append(out.BlockedReasons, TaskBlockedReason{
			Stage: row.Stage,
			Code:  row.Code,
			Count: row.Count,
		})
	}

	var waitingCreated []string
	err = tx.SelectContext(ctx, &waitingCreated, `SELECT t.created_at
FROM tasks t
JOIN task_checkpoints k ON k.task_id=t.id
WHERE t.stage='SOURCING' AND t.stage_status='PENDING' AND k.sourcing_next_check_at IS NOT NULL`)
	if err != nil {
		return TaskReview{}, err
	}
	for _, raw := range waitingCreated {
		createdAt, err := parseSQLiteTimestamp(raw)
		if err != nil {
			return TaskReview{}, err
		}
		out.Waiting.Count++
		age := now.Sub(createdAt)
		switch {
		case age < 24*time.Hour:
			out.Waiting.UnderDay++
		case age < 7*24*time.Hour:
			out.Waiting.UnderWeek++
		case age < 30*24*time.Hour:
			out.Waiting.UnderMonth++
		default:
			out.Waiting.OverMonth++
		}
	}

	if err := tx.Commit(); err != nil {
		return TaskReview{}, err
	}
	return out, nil
}

func newEmptyTaskReview(start, end time.Time, loc *time.Location, days int) TaskReview {
	series := make([]TaskReviewDay, 0, days)
	for i := 0; i < days; i++ {
		series = append(series, TaskReviewDay{
			Date: start.AddDate(0, 0, i).In(loc).Format("2006-01-02"),
		})
	}
	return TaskReview{
		RangeStartedAt: start,
		RangeEndedAt:   end,
		Timezone:       loc.String(),
		Days:           series,
		BlockedReasons: []TaskBlockedReason{},
	}
}

func summarizeDurations(samples []float64) *DurationStat {
	n := len(samples)
	if n == 0 {
		return nil
	}
	sorted := append([]float64(nil), samples...)
	slices.Sort(sorted)
	var median float64
	if n%2 == 1 {
		median = sorted[n/2]
	} else {
		median = (sorted[n/2-1] + sorted[n/2]) / 2
	}
	pos := 0.9 * float64(n-1)
	lo := int(pos)
	hi := min(lo+1, n-1)
	frac := pos - float64(lo)
	p90 := sorted[lo] + frac*(sorted[hi]-sorted[lo])
	return &DurationStat{
		SampleCount:   n,
		MedianSeconds: median,
		P90Seconds:    p90,
	}
}
