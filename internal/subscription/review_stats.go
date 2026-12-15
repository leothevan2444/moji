package subscription

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

type SubscriptionReview struct {
	RangeStartedAt         time.Time
	RangeEndedAt           time.Time
	Discovered             int
	AutoQueued             int
	SentToReview           int
	PolicySkipped          int
	Undecided              int
	ReviewApproved         int
	ReviewRejected         int
	CheckRuns              int
	CheckSucceeded         int
	CheckFailed            int
	CheckSkipped           int
	CheckCoverageStartedAt *time.Time
}

type releaseReviewStatsReader interface {
	SubscriptionReleaseReviewStats(ctx context.Context, start, end time.Time) (autoQueued, sentToReview, policySkipped, undecided, reviewApproved, reviewRejected int, err error)
}

func (s *SQLiteStore) SubscriptionReleaseReviewStats(ctx context.Context, start, end time.Time) (autoQueued, sentToReview, policySkipped, undecided, reviewApproved, reviewRejected int, err error) {
	tx, err := s.db.BeginTxx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return 0, 0, 0, 0, 0, 0, err
	}
	defer tx.Rollback()

	startText := formatTimestamp(start)
	endText := formatTimestamp(end)

	var entities struct {
		AutoQueued    int `db:"auto_queued"`
		SentToReview  int `db:"sent_to_review"`
		PolicySkipped int `db:"policy_skipped"`
		Undecided     int `db:"undecided"`
	}
	err = tx.GetContext(ctx, &entities, `SELECT
 COALESCE(SUM(CASE WHEN decision='DOWNLOADED' THEN 1 ELSE 0 END), 0) AS auto_queued,
 COALESCE(SUM(CASE WHEN decision='QUEUED' THEN 1 ELSE 0 END), 0) AS sent_to_review,
 COALESCE(SUM(CASE WHEN decision='BLOCKED' THEN 1 ELSE 0 END), 0) AS policy_skipped,
 COALESCE(SUM(CASE WHEN decision NOT IN ('DOWNLOADED','QUEUED','BLOCKED') AND NOT (status='processed' AND COALESCE(task_id,'')='') THEN 1 ELSE 0 END), 0) AS undecided
FROM subscription_release_entities
WHERE julianday(created_at) BETWEEN julianday(?) AND julianday(?)`, startText, endText)
	if err != nil {
		return 0, 0, 0, 0, 0, 0, err
	}

	var reviews struct {
		Approved int `db:"approved"`
		Rejected int `db:"rejected"`
	}
	err = tx.GetContext(ctx, &reviews, `SELECT
 COALESCE(SUM(CASE WHEN status='APPROVED' THEN 1 ELSE 0 END), 0) AS approved,
 COALESCE(SUM(CASE WHEN status='REJECTED' THEN 1 ELSE 0 END), 0) AS rejected
FROM subscription_release_reviews
WHERE status IN ('APPROVED', 'REJECTED')
 AND julianday(updated_at) BETWEEN julianday(?) AND julianday(?)`, startText, endText)
	if err != nil {
		return 0, 0, 0, 0, 0, 0, err
	}

	if err := tx.Commit(); err != nil {
		return 0, 0, 0, 0, 0, 0, err
	}
	return entities.AutoQueued, entities.SentToReview, entities.PolicySkipped, entities.Undecided, reviews.Approved, reviews.Rejected, nil
}

func (s *Service) SubscriptionReview(ctx context.Context, start, end time.Time) (SubscriptionReview, error) {
	if err := ctx.Err(); err != nil {
		return SubscriptionReview{}, err
	}
	out := SubscriptionReview{
		RangeStartedAt: start,
		RangeEndedAt:   end,
	}
	if reader, ok := s.store.(releaseReviewStatsReader); ok {
		autoQueued, sentToReview, policySkipped, undecided, approved, rejected, err := reader.SubscriptionReleaseReviewStats(ctx, start, end)
		if err != nil {
			return SubscriptionReview{}, err
		}
		out.AutoQueued = autoQueued
		out.SentToReview = sentToReview
		out.PolicySkipped = policySkipped
		out.Undecided = undecided
		out.Discovered = autoQueued + sentToReview + policySkipped + undecided
		out.ReviewApproved = approved
		out.ReviewRejected = rejected
	} else {
		return SubscriptionReview{}, fmt.Errorf("subscription store does not support review statistics")
	}

	if s.checks != nil {
		s.checks.mu.Lock()
		runs := append([]CheckRun(nil), s.checks.runs...)
		s.checks.mu.Unlock()
		applyCheckReviewRuns(&out, runs, start, end)
		return out, nil
	}

	if loader, ok := s.store.(CheckRunStore); ok {
		runs, err := loader.LoadCheckRuns(ctx)
		if err != nil {
			return SubscriptionReview{}, err
		}
		applyCheckReviewRuns(&out, runs, start, end)
	}
	return out, nil
}

func applyCheckReviewRuns(out *SubscriptionReview, runs []CheckRun, start, end time.Time) {
	var minStarted *time.Time
	for _, run := range runs {
		if run.Status == "RUNNING" {
			continue
		}
		if run.StartedAt.Before(start) || run.StartedAt.After(end) {
			continue
		}
		out.CheckRuns++
		if minStarted == nil || run.StartedAt.Before(*minStarted) {
			t := run.StartedAt
			minStarted = &t
		}
		for _, item := range run.Items {
			switch item.Status {
			case "SUCCEEDED":
				out.CheckSucceeded++
			case "FAILED", "INTERRUPTED":
				out.CheckFailed++
			case "SKIPPED":
				out.CheckSkipped++
			}
		}
	}
	out.CheckCoverageStartedAt = minStarted
}
