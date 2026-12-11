package graphqlapi

import (
	"context"

	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/indexer"
)

type IndexerEventsService interface {
	Subscribe() (<-chan indexer.Event, func(), error)
}

func (r *Resolver) indexerEvents(ctx context.Context) (<-chan *model.IndexerEvent, error) {
	if r.IndexerEventSource == nil {
		return nil, indexer.ErrNotConfigured
	}
	events, unsubscribe, err := r.IndexerEventSource.Subscribe()
	if err != nil {
		return nil, err
	}
	return coalesceSubscription(ctx, events, unsubscribe, func(event indexer.Event) *model.IndexerEvent {
		return &model.IndexerEvent{StreamID: event.StreamID, Sequence: event.Sequence, Kind: model.IndexerEventKind(event.Kind)}
	}), nil
}
