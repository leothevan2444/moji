package graphqlapi

import (
	"context"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/indexer"
	"github.com/leothevan2444/moji/internal/torrentsearch"
)

type TorrentSearchService interface {
	StartSearch(context.Context, torrentsearch.Input) (torrentsearch.Snapshot, error)
	Get(context.Context, string, torrentsearch.Page) (torrentsearch.Snapshot, error)
	CancelSearch(context.Context, string) (torrentsearch.Snapshot, error)
	ResourceID(context.Context, string, string) (string, error)
	Subscribe(context.Context, string) (<-chan torrentsearch.Event, func(), error)
}

func torrentSearchToModel(snapshot torrentsearch.Snapshot) *model.TorrentSearch {
	out := &model.TorrentSearch{FilterInstanceIds: append([]string{}, snapshot.FilterInstanceIDs...), FilterInstanceID: nilIfEmpty(snapshot.FilterInstanceID), CandidateQuery: snapshot.CandidateQuery, ID: snapshot.ID, State: model.TorrentSearchState(snapshot.State), Revision: snapshot.Revision, Keywords: snapshot.Query.Keywords, TaskID: nilIfEmpty(snapshot.TaskID), CreatedAt: snapshot.CreatedAt.UTC().Format(time.RFC3339Nano), UpdatedAt: snapshot.UpdatedAt.UTC().Format(time.RFC3339Nano), ExpiresAt: snapshot.ExpiresAt.UTC().Format(time.RFC3339Nano), FinishedAt: formatOptionalTimeNano(snapshot.FinishedAt), CancelRequested: snapshot.CancelRequested, Partial: snapshot.Partial, Truncated: snapshot.Truncated, ErrorCode: nilIfEmpty(snapshot.ErrorCode), CorrelationID: snapshot.CorrelationID, Total: snapshot.Total, Offset: snapshot.Offset, Limit: snapshot.Limit, Sites: []*model.TorrentSearchSite{}, Candidates: []*model.TorrentSearchCandidate{}}
	for _, site := range snapshot.Sites {
		report := site.Report
		item := &model.TorrentSearchSite{InstanceID: site.InstanceID, Name: site.Name, State: model.TorrentSearchSiteState(site.State), Results: report.Results, CandidateCount: site.CandidateCount, CacheHit: report.CacheHit, FetchedAt: formatOptionalTimeNano(site.FetchedAt), ElapsedMs: report.Elapsed.Milliseconds(), Partial: report.Partial, Truncated: report.Truncated, ErrorCode: nilIfEmpty(report.Code), CorrelationID: nilIfEmpty(report.CorrelationID), RetryAt: formatOptionalTimeNano(report.RetryAt)}
		if site.Kind != "" {
			kind := model.IndexerSourceKind(site.Kind)
			item.Kind = &kind
		}
		out.Sites = append(out.Sites, item)
	}
	out.Candidates = torrentSearchCandidatesToModel(snapshot.Candidates)
	return out
}
func (r *Resolver) startTorrentSearch(ctx context.Context, input model.StartTorrentSearchInput) (*model.TorrentSearch, error) {
	if r.SearchRuns == nil {
		return nil, indexer.ErrNotConfigured
	}
	query := indexer.Query{Keywords: input.Keywords, Categories: input.Categories, InstanceIDs: input.InstanceIds, Parameters: map[string]string{}}
	if input.Mode != nil {
		query.Mode = *input.Mode
	}
	if input.Limit != nil {
		query.Limit = *input.Limit
	}
	if input.Refresh != nil && *input.Refresh {
		query.CachePolicy = indexer.CacheRefresh
	}
	if len(input.Parameters) > 64 {
		return nil, torrentsearch.ErrInvalid
	}
	for _, pair := range input.Parameters {
		if pair == nil {
			return nil, torrentsearch.ErrInvalid
		}
		if _, exists := query.Parameters[pair.Key]; exists {
			return nil, torrentsearch.ErrInvalid
		}
		query.Parameters[pair.Key] = pair.Value
	}
	taskID := ""
	if input.TaskID != nil {
		taskID = strings.TrimSpace(*input.TaskID)
		if taskID == "" || r.TaskRuntime == nil {
			return nil, torrentsearch.ErrInvalid
		}
		task, err := r.TaskRuntime.FindTask(ctx, taskID)
		if err != nil {
			return nil, err
		}
		if task == nil || task.Code == "" || film.Code(query.Keywords) != task.Code {
			return nil, torrentsearch.ErrInvalid
		}
	}
	snapshot, err := r.SearchRuns.StartSearch(ctx, torrentsearch.Input{Query: query, TaskID: taskID})
	if err != nil {
		return nil, err
	}
	return torrentSearchToModel(snapshot), nil
}
func (r *Resolver) torrentSearch(ctx context.Context, id string, offset, limit *int, sort *model.TorrentSearchSort, instanceID, candidateQuery *string, instanceIDs []string) (*model.TorrentSearch, error) {
	if r.SearchRuns == nil {
		return nil, indexer.ErrNotConfigured
	}
	page := torrentsearch.Page{InstanceIDs: instanceIDs}
	if instanceID != nil {
		page.InstanceID = *instanceID
	}
	if candidateQuery != nil {
		page.CandidateQuery = *candidateQuery
	}
	if offset != nil {
		page.Offset = *offset
	}
	if limit != nil {
		page.Limit = *limit
	}
	if sort != nil {
		page.Sort = string(*sort)
	}
	snapshot, err := r.SearchRuns.Get(ctx, id, page)
	if err != nil {
		return nil, err
	}
	return torrentSearchToModel(snapshot), nil
}
func (r *Resolver) cancelTorrentSearch(ctx context.Context, id string) (*model.TorrentSearch, error) {
	if r.SearchRuns == nil {
		return nil, indexer.ErrNotConfigured
	}
	snapshot, err := r.SearchRuns.CancelSearch(ctx, id)
	if err != nil {
		return nil, err
	}
	return torrentSearchToModel(snapshot), nil
}
func (r *Resolver) torrentSearchEvents(ctx context.Context, id string) (<-chan *model.TorrentSearchEvent, error) {
	if r.SearchRuns == nil {
		return nil, indexer.ErrNotConfigured
	}
	events, unsubscribe, err := r.SearchRuns.Subscribe(ctx, id)
	if err != nil {
		return nil, err
	}
	return coalesceSubscription(ctx, events, unsubscribe, func(event torrentsearch.Event) *model.TorrentSearchEvent {
		return &model.TorrentSearchEvent{StreamID: event.StreamID, Sequence: event.Sequence, SearchID: event.SearchID}
	}), nil
}

func torrentSearchCandidatesToModel(candidates []torrentsearch.Candidate) []*model.TorrentSearchCandidate {
	out := make([]*model.TorrentSearchCandidate, 0, len(candidates))
	for _, candidate := range candidates {
		categories := append([]int{}, candidate.Categories...)
		out = append(out, &model.TorrentSearchCandidate{ID: candidate.ID, InstanceID: candidate.InstanceID, InstanceName: candidate.InstanceName, Kind: model.IndexerSourceKind(candidate.Kind), Title: candidate.Title, DetailsURL: nilIfEmpty(candidate.DetailsURL), InfoHash: nilIfEmpty(candidate.InfoHash), Size: candidate.Size, Seeders: candidate.Seeders, Peers: candidate.Peers, PublishedAt: formatOptionalTimeNano(candidate.PublishedAt), Categories: categories})
	}
	return out
}
