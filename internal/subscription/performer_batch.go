package subscription

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/leothevan2444/moji/internal/batch"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/performer"
)

const (
	MaxPerformerBatchSize        = 100
	defaultPerformerBatchWorkers = 4
)

var (
	ErrPerformerBatchEmpty    = errors.New("performer batch requires at least one performer")
	ErrPerformerBatchTooLarge = errors.New("performer batch exceeds maximum size")
)

func (s *Service) SubscribePerformers(ctx context.Context, ids []string) (PerformerBatchPayload, error) {
	return s.runPerformerBatch(ctx, "subscribe", ids, func(ctx context.Context, id string) PerformerBatchResult {
		unlock := s.lockPerformerOperation(id)
		defer unlock()
		item, found, err := s.loadBatchPerformer(ctx, id)
		if err != nil {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusFailed, ReasonCode: PerformerBatchReasonStashUpdateFailed}
		}
		if !found {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSkipped, ReasonCode: PerformerBatchReasonPerformerNotFound}
		}
		if item.Subscribed {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSkipped, ReasonCode: PerformerBatchReasonAlreadySubscribed, Performer: &item}
		}
		state, err := s.subscribePerformer(ctx, id)
		if err != nil {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusFailed, ReasonCode: PerformerBatchReasonStashUpdateFailed, Performer: &item}
		}
		return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSucceeded, ReasonCode: PerformerBatchReasonSubscribed, Performer: &state.Performer, State: &state}
	})
}

func (s *Service) UnsubscribePerformers(ctx context.Context, ids []string) (PerformerBatchPayload, error) {
	return s.runPerformerBatch(ctx, "unsubscribe", ids, func(ctx context.Context, id string) PerformerBatchResult {
		unlock := s.lockPerformerOperation(id)
		defer unlock()
		item, found, err := s.loadBatchPerformer(ctx, id)
		if err != nil {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusFailed, ReasonCode: PerformerBatchReasonStashUpdateFailed}
		}
		if !found {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSkipped, ReasonCode: PerformerBatchReasonPerformerNotFound}
		}
		if !item.Subscribed {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSkipped, ReasonCode: PerformerBatchReasonNotSubscribed, Performer: &item}
		}
		if err := s.unsubscribePerformer(ctx, id); err != nil {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusFailed, ReasonCode: PerformerBatchReasonStashUpdateFailed, Performer: &item}
		}
		item.Subscribed = false
		return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSucceeded, ReasonCode: PerformerBatchReasonUnsubscribed, Performer: &item}
	})
}

func (s *Service) RefreshSubscribedPerformers(ctx context.Context, ids []string) (payload PerformerBatchPayload, resultErr error) {
	cleaned, err := normalizePerformerBatchIDs(ids)
	if err != nil {
		return payload, err
	}
	scope := "SELECTED"
	if len(cleaned) == 1 {
		scope = "SINGLE"
	}
	ctx, _, owner, err := s.beginCheck(ctx, scope, cleaned, "MANUAL")
	if err != nil {
		return payload, err
	}
	if owner {
		defer func() { s.finishCheck(ctx, resultErr) }()
	}

	return s.runPerformerBatch(ctx, "refresh", cleaned, func(ctx context.Context, id string) PerformerBatchResult {
		state, err := s.executeCheckItem(ctx, id)
		if errors.Is(err, errCheckPerformerNotFound) {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSkipped, ReasonCode: PerformerBatchReasonPerformerNotFound}
		}
		if err != nil || state.LastError != "" {
			return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusFailed, ReasonCode: PerformerBatchReasonRefreshFailed, Performer: &state.Performer, State: &state}
		}
		return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusSucceeded, ReasonCode: PerformerBatchReasonRefreshed, Performer: &state.Performer, State: &state}
	})
}

func (s *Service) loadBatchPerformer(ctx context.Context, id string) (performer.Performer, bool, error) {
	raw, err := s.stash.FindPerformerByID(ctx, id)
	if err != nil {
		return performer.Performer{}, false, err
	}
	if raw == nil {
		return performer.Performer{}, false, nil
	}
	item := performer.FromStashFragment(raw, s.customFieldKey)
	item.ImagePath = s.proxyStashImage(ctx, item.ImagePath)
	return item, true, nil
}

func (s *Service) runPerformerBatch(ctx context.Context, action string, ids []string, operation func(context.Context, string) PerformerBatchResult) (PerformerBatchPayload, error) {
	cleaned, err := normalizePerformerBatchIDs(ids)
	if err != nil {
		return PerformerBatchPayload{}, err
	}
	results := batch.Run(ctx, cleaned, defaultPerformerBatchWorkers, operation, func(id string) PerformerBatchResult {
		return PerformerBatchResult{PerformerID: id, Status: PerformerBatchStatusFailed, ReasonCode: PerformerBatchReasonCancelled}
	})

	batchID := "performer-batch-" + uuid.NewString()
	if action == "refresh" {
		if id, ok := ctx.Value(checkRunContextKey{}).(string); ok {
			batchID = id
		}
	}
	payload := PerformerBatchPayload{BatchID: batchID, Results: results}
	payload.Summary.RequestedCount = len(results)
	for _, result := range results {
		switch result.Status {
		case PerformerBatchStatusSucceeded:
			payload.Summary.SucceededCount++
		case PerformerBatchStatusSkipped:
			payload.Summary.SkippedCount++
		default:
			payload.Summary.FailedCount++
		}
	}
	logging.Infof("subscription: performer batch completed batch_id=%s action=%s requested=%d succeeded=%d skipped=%d failed=%d", payload.BatchID, action, payload.Summary.RequestedCount, payload.Summary.SucceededCount, payload.Summary.SkippedCount, payload.Summary.FailedCount)
	return payload, nil
}

func normalizePerformerBatchIDs(ids []string) ([]string, error) {
	return batch.NormalizeIDs(ids, MaxPerformerBatchSize, ErrPerformerBatchEmpty, ErrPerformerBatchTooLarge)
}

func (s *Service) lockPerformerOperation(id string) func() {
	return s.operations.Lock(id)
}
