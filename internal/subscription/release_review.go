package subscription

import (
	"context"
	"errors"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/ordering"
	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
	"slices"
	"sort"
	"strings"
)

func reviewFilm(r ReleaseReview) film.Snapshot {
	return film.Snapshot{Endpoint: film.Endpoint(strings.TrimPrefix(r.Source, "stash-box:")), SceneID: r.SceneID, Code: r.Code, Title: r.Title, Date: r.Date}
}
func (s *Service) reviewRecordsLocked(ctx context.Context) (map[string]ReleaseReview, error) {
	rows, err := s.reviews.ListReleaseReviews(ctx)
	if err != nil {
		return nil, err
	}
	out := map[string]ReleaseReview{}
	for _, r := range rows {
		out[r.Key] = r
	}
	return out, nil
}
func (s *Service) reviewTaskIDs(ctx context.Context, rows []ReleaseReview) (map[string]string, error) {
	targets := make([]film.Snapshot, 0, len(rows))
	for _, r := range rows {
		targets = append(targets, reviewFilm(r))
	}
	if provider, ok := s.reviewTasks.(interface {
		FilmTaskIDs(context.Context, []film.Snapshot) (map[string]string, error)
	}); ok {
		return provider.FilmTaskIDs(ctx, targets)
	}
	out := map[string]string{}
	if s.reviewTasks == nil {
		return out, nil
	}
	tasks, err := s.reviewTasks.ListTasks(ctx)
	if err != nil {
		return nil, err
	}
	for _, task := range tasks {
		if task != nil && task.Film != nil {
			out[task.Film.Key()] = task.ID
		}
	}
	return out, nil
}
func (s *Service) attachReviewTasks(ctx context.Context, rows []ReleaseReview) error {
	ids, err := s.reviewTaskIDs(ctx, rows)
	if err != nil {
		return err
	}
	for i := range rows {
		rows[i].TaskID = ids[reviewFilm(rows[i]).Key()]
	}
	return nil
}
func (s *Service) resolvePendingReviews(ctx context.Context, records map[string]ReleaseReview) error {
	pending := []ReleaseReview{}
	for _, r := range records {
		if r.Status == ReviewPending || (r.Status == ReviewApproved && r.Error != "") {
			pending = append(pending, r)
		}
	}
	if len(pending) == 0 {
		return nil
	}
	if err := s.attachReviewTasks(ctx, pending); err != nil {
		return err
	}
	for start := 0; start < len(pending); start += 100 {
		batch := pending[start:min(start+100, len(pending))]
		changed := []ReleaseReview{}
		for _, r := range batch {
			if r.TaskID != "" {
				if r.Status == ReviewPending {
					r.Status = ReviewResolved
				}
				r.UpdatedAt = s.now().UTC()
				r.Error, r.FailureCode = "", ""
				records[r.Key] = r
				changed = append(changed, r)
			}
		}
		if len(changed) > 0 {
			if err := s.reviews.PutReleaseReviews(ctx, changed); err != nil {
				return err
			}
		}
	}
	return nil
}
func (s *Service) SynchronizeReleaseReviewTasks(ctx context.Context) error {
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	records, err := s.reviewRecordsLocked(ctx)
	if err != nil {
		return err
	}
	if err = s.resolvePendingReviews(ctx, records); err != nil {
		return err
	}
	s.publishReviewChanges(records)
	return nil
}
func (s *Service) PendingReviewPerformerCounts(ctx context.Context) (map[string]int, error) {
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	records, err := s.reviewRecordsLocked(ctx)
	if err != nil {
		return nil, err
	}
	if err = s.resolvePendingReviews(ctx, records); err != nil {
		return nil, err
	}
	out := map[string]int{}
	for _, r := range records {
		if r.Status == ReviewPending {
			for _, a := range r.Performers {
				out[a.ID]++
			}
		}
	}
	return out, nil
}
func (s *Service) publishReviewChanges(records map[string]ReleaseReview) {
	seen := map[string]bool{}
	for _, r := range records {
		for _, a := range r.Performers {
			if !seen[a.ID] {
				s.publishEvent(PerformerSubscriptionEventUpdated, a.ID, nil)
				seen[a.ID] = true
			}
		}
	}
}
func applyReviewCount(item *SubscribedPerformer, counts map[string]int) {
	item.ReviewReleaseCount = counts[item.Performer.ID]
	item.PendingReleaseCount += item.ReviewReleaseCount
}
func (s *Service) applyStoredReviewSummary(ctx context.Context, item *SubscribedPerformer) {
	counts, err := s.reviews.PendingReviewCounts(ctx)
	if err != nil {
		return
	}
	applyReviewCount(item, counts)
}

// Only policy REVIEW creates a manual decision; existing decisions remain authoritative.
func (s *Service) ensureManualReview(ctx context.Context, h releaseHistory) error {
	existing, err := s.reviews.GetReleaseReview(ctx, h.Key)
	if err != nil {
		return err
	}
	if existing == nil && h.Decision != ReleaseDecisionQueued {
		return nil
	}
	var r ReleaseReview
	exists := existing != nil
	if exists {
		r = *existing
	}
	if !exists {
		r = ReleaseReview{RecordedRelease: h.RecordedRelease, SceneID: h.SceneID, ImageURL: h.ImageURL, Status: ReviewPending, UpdatedAt: s.now().UTC()}
		r.TaskID = ""
		r.Decision = ""
	}
	for _, a := range h.Performers {
		found := false
		for i, old := range r.Performers {
			if old.ID == a.ID {
				r.Performers[i].Name = a.Name
				found = true
				break
			}
		}
		if !found {
			r.Performers = append(r.Performers, a)
		}
	}
	return s.reviews.PutReleaseReviews(ctx, []ReleaseReview{r})
}
func (s *Service) ListReleaseReviews(ctx context.Context, query ReleaseReviewQuery) (ReleaseReviewPage, error) {
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	var records map[string]ReleaseReview
	var err error
	if query.Key != "" {
		records = map[string]ReleaseReview{}
		var r *ReleaseReview
		r, err = s.reviews.GetReleaseReview(ctx, query.Key)
		if r != nil {
			records[r.Key] = *r
		}
	} else {
		records, err = s.reviewRecordsLocked(ctx)
	}
	if err != nil {
		return ReleaseReviewPage{}, err
	}
	if err := s.resolvePendingReviews(ctx, records); err != nil {
		return ReleaseReviewPage{}, err
	}
	page := ReleaseReviewPage{Page: query.Page, PageSize: query.PageSize, Items: []ReleaseReview{}, Performers: []ReviewPerformer{}}
	if page.Page < 1 {
		page.Page = 1
	}
	if page.PageSize < 1 {
		page.PageSize = 24
	}
	if page.PageSize > 100 {
		page.PageSize = 100
	}
	seenActors := make(map[string]bool)
	actorCounts := make(map[string]int)
	items := make([]ReleaseReview, 0)
	for _, record := range records {
		matchesActor := len(query.PerformerIDs) == 0
		for i, actor := range record.Performers {
			if record.Status == ReviewPending {
				actorCounts[actor.ID]++
			}
			if actor.Name == "" {
				actor.Name = actor.ID
			}
			record.Performers[i] = actor
			if !seenActors[actor.ID] {
				page.Performers = append(page.Performers, actor)
				seenActors[actor.ID] = true
			}
			if slices.Contains(query.PerformerIDs, actor.ID) {
				matchesActor = true
			}
		}
		if !matchesActor {
			continue
		}
		if search := strings.ToLower(strings.TrimSpace(query.Search)); search != "" && !strings.Contains(strings.ToLower(record.Code+" "+record.Title+" "+strings.Join(record.PerformerNames, " ")), search) {
			continue
		}
		if query.Reason != "" && record.DecisionReason != query.Reason {
			continue
		}
		if record.Status == ReviewPending {
			page.PendingCount++
		}
		if record.Status == ReviewApproved && record.Error != "" {
			page.FailedCount++
		}
		if record.Status != ReviewPending && !(record.Status == ReviewApproved && record.Error != "") {
			page.HistoryCount++
		}
		switch query.View {
		case "PENDING":
			if record.Status != ReviewPending {
				continue
			}
		case "RETRY":
			if record.Status != ReviewApproved || record.Error == "" {
				continue
			}
		case "HISTORY":
			if record.Status == ReviewPending || (record.Status == ReviewApproved && record.Error != "") {
				continue
			}
		}
		if query.Status != "ALL" && record.Status != query.Status && !(query.Status == "" && record.Status == ReviewPending) {
			continue
		}
		items = append(items, record)
	}
	sort.Slice(items, func(i, j int) bool {
		left, right := items[i], items[j]
		comparison := 0
		switch query.Sort {
		case "CODE":
			comparison = ordering.Compare(left.Code, right.Code)
		case "DATE":
			if (left.Date == "") != (right.Date == "") {
				return left.Date != ""
			}
			comparison = strings.Compare(left.Date, right.Date)
		default:
			comparison = left.SeenAt.Compare(right.SeenAt)
		}
		if comparison != 0 {
			if query.Direction == "ASC" {
				return comparison < 0
			}
			return comparison > 0
		}
		return left.Key < right.Key
	})
	sort.Slice(page.Performers, func(i, j int) bool { return page.Performers[i].Name < page.Performers[j].Name })
	for i := range page.Performers {
		page.Performers[i].PendingCount = actorCounts[page.Performers[i].ID]
	}
	page.TotalCount = len(items)
	page.TotalPages = (len(items) + page.PageSize - 1) / page.PageSize
	if page.TotalPages > 0 && page.Page > page.TotalPages {
		page.Page = page.TotalPages
	}
	start := min((page.Page-1)*page.PageSize, len(items))
	end := min(start+page.PageSize, len(items))
	page.Items = items[start:end]
	if err := s.attachReviewTasks(ctx, page.Items); err != nil {
		return ReleaseReviewPage{}, err
	}
	var allActors []*stashgraphql.PerformerFragment
	if len(page.Items) > 0 && s.stash != nil {
		if actors, err := s.stash.AllPerformers(ctx); err == nil {
			allActors = actors
		}
	}
	for i := range page.Items {
		page.Items[i].PerformerLinks = matchStashPerformerLinks(
			page.Items[i].PerformerNames,
			page.Items[i].Performers,
			allActors,
		)
	}
	return page, nil
}

func (s *Service) ProcessReleaseReviews(ctx context.Context, keys []string, action ReviewAction) (ReleaseReviewPayload, error) {
	if len(keys) == 0 || len(keys) > 100 {
		return ReleaseReviewPayload{}, errors.New("subscription: select between 1 and 100 releases")
	}
	if action != ReviewDownload && action != ReviewReject && action != ReviewReconsider {
		return ReleaseReviewPayload{}, errors.New("subscription: unknown review action")
	}
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	records, err := s.reviewRecordsLocked(ctx)
	if err != nil {
		return ReleaseReviewPayload{}, err
	}
	if err = s.resolvePendingReviews(ctx, records); err != nil {
		return ReleaseReviewPayload{}, err
	}
	payload := ReleaseReviewPayload{Results: []ReleaseReviewResult{}}
	seen := map[string]bool{}
	for _, key := range keys {
		if seen[key] {
			continue
		}
		seen[key] = true
		result := ReleaseReviewResult{Key: key, Outcome: "SKIPPED", ReasonCode: "ALREADY_HANDLED"}
		r, exists := records[key]
		if !exists {
			result.Outcome, result.ReasonCode = "FAILED", "NOT_FOUND"
		} else if ctx.Err() != nil {
			result.Outcome, result.ReasonCode = "FAILED", "CANCELLED"
		} else {
			allowed := action == ReviewReconsider && r.Status != ReviewPending || action == ReviewReject && (r.Status == ReviewPending || r.Status == ReviewApproved) || action == ReviewDownload && (r.Status == ReviewPending || r.Status == ReviewApproved)
			if allowed {
				r.Error, r.FailureCode = "", ""
				r.UpdatedAt = s.now().UTC()
				switch action {
				case ReviewDownload:
					r.Status = ReviewApproved
				case ReviewReject:
					r.Status = ReviewRejected
				case ReviewReconsider:
					r.Status = ReviewPending
				}
				// Save the decision before task creation. A failed save must never admit a task.
				if err = s.reviews.PutReleaseReviews(ctx, []ReleaseReview{r}); err != nil {
					result.Outcome, result.ReasonCode = "FAILED", "SAVE_FAILED"
				} else {
					result.Outcome, result.ReasonCode = "SUCCEEDED", "UPDATED"
					records[key] = r
					switch action {
					case ReviewReject:
						result.ReasonCode = "REJECTED"
					case ReviewReconsider:
						result.ReasonCode = "RECONSIDERED"
					case ReviewDownload:
						attempt := releaseHistory{RecordedRelease: r.RecordedRelease, SceneID: r.SceneID, ImageURL: r.ImageURL, Performers: r.Performers}
						attempt.Film = nil
						if err = s.downloadHistoryLocked(ctx, &attempt); err != nil {
							s.failReleaseHistory(&attempt, err)
							r.Error, r.FailureCode = attempt.Error, attempt.FailureCode
							result.Outcome, result.ReasonCode = "FAILED", "TASK_CREATION_FAILED"
						} else {
							r.TaskID = attempt.TaskID
							r.InLibrary = attempt.Status == historyInLibrary
							result.ReasonCode = "DOWNLOAD_READY"
							if r.InLibrary {
								result.ReasonCode = "ALREADY_IN_LIBRARY"
							}
						}
						r.UpdatedAt = s.now().UTC()
						if err = s.reviews.PutReleaseReviews(ctx, []ReleaseReview{r}); err != nil {
							result.Outcome, result.ReasonCode = "FAILED", "SAVE_FAILED"
						} else {
							records[key] = r
						}
					}
				}
			}
			result.Release = &r
		}
		switch result.Outcome {
		case "SUCCEEDED":
			payload.SucceededCount++
		case "SKIPPED":
			payload.SkippedCount++
		default:
			payload.FailedCount++
		}
		payload.Results = append(payload.Results, result)
	}
	s.publishReviewChanges(records)
	return payload, nil
}
