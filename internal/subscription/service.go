package subscription

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/imagecache"
	"github.com/leothevan2444/moji/internal/logging"
	"github.com/leothevan2444/moji/internal/metadata"
	"github.com/leothevan2444/moji/internal/performer"
	"github.com/leothevan2444/moji/internal/releasedate"
	"github.com/leothevan2444/moji/internal/taskruntime"
	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

var errNoMatchingStashBoxMapping = errors.New("subscription: no stash_id matched any configured stash-box endpoint")

type StashClient interface {
	PerformerSubscriptionFlags(context.Context) ([]*stashgraphql.PerformerSubscriptionFlags_AllPerformers, error)
	AllPerformers(ctx context.Context) ([]*stashgraphql.PerformerFragment, error)
	FindPerformerByID(ctx context.Context, id string) (*stashgraphql.PerformerFragment, error)
	FindScenes(ctx context.Context, sceneFilter *stashgraphql.SceneFilterType, filter *stashgraphql.FindFilterType) ([]*stashgraphql.SceneFragment, error)
	UpdatePerformerCustomFields(ctx context.Context, id string, partial map[string]any, remove []string) (*stashgraphql.PerformerFragment, error)
}

type TaskCreator interface {
	QueueSubscriptionRelease(ctx context.Context, target film.Snapshot) (*taskruntime.Task, error)
}

type Service struct {
	checks           *checkTracker
	stash            StashClient
	metadata         *metadata.Service
	taskCreator      TaskCreator
	imageProxy       *imagecache.Service
	stashImageConfig func() (string, string)
	store            Store
	customFieldKey   string
	now              func() time.Time
	eventPublisher   PerformerSubscriptionEventPublisher

	policyMu         sync.RWMutex
	releasePolicy    ReleasePolicyConfig
	operationMu      sync.Mutex
	operations       map[string]*performerOperationLock
	upcomingMu       sync.Mutex
	timezoneProvider func() string
	reviewMu         sync.Mutex
	reviews          ReleaseReviewStore
	history          releaseHistoryStore
	reviewTasks      ReviewTaskLister
}

func (s *Service) SetImageProxy(proxy *imagecache.Service, stashConfig func() (string, string)) {
	s.imageProxy = proxy
	s.stashImageConfig = stashConfig
}

func (s *Service) proxyImage(ctx context.Context, kind imagecache.SourceKind, instance, raw, apiKey string) string {
	if s.imageProxy == nil || strings.TrimSpace(raw) == "" {
		return raw
	}
	value, err := s.imageProxy.Register(ctx, imagecache.Descriptor{Kind: kind, InstanceURL: instance, ImageURL: raw, APIKey: apiKey})
	if err != nil {
		logging.Warnf("subscription: register image proxy: %v", err)
		return ""
	}
	return value
}

func (s *Service) proxyStashImage(ctx context.Context, raw string) string {
	if s.stashImageConfig == nil {
		return raw
	}
	base, key := s.stashImageConfig()
	return s.proxyImage(ctx, imagecache.SourceStash, base, raw, key)
}

const (
	releaseQueryPerPage          = 40
	releaseQueryPollMaxPages     = 2
	releaseQueryBackfillMaxPages = 6
)

type releaseFetchMode string

const (
	releaseFetchModePoll     releaseFetchMode = "poll"
	releaseFetchModeBackfill releaseFetchMode = "backfill"
)

type releaseFetchStrategy struct {
	mode     releaseFetchMode
	perPage  int
	maxPages int
}

type releaseFetchStats struct {
	pagesRequested  int
	pagesWithResult int
	stopReason      string
}

func NewService(stash StashClient, source *metadata.Service, taskCreator TaskCreator, store Store) (*Service, error) {
	if stash == nil {
		return nil, errors.New("subscription: stash client is required")
	}
	if store == nil {
		store = NewMemoryStore()
	}
	taskLister, _ := taskCreator.(ReviewTaskLister)
	reviewStore, ok := store.(ReleaseReviewStore)
	if !ok {
		return nil, errors.New("subscription: store must support durable release reviews")
	}
	if source == nil {
		return nil, errors.New("subscription: metadata source is required")
	}
	service := &Service{
		stash:          stash,
		metadata:       source,
		taskCreator:    taskCreator,
		store:          store,
		reviews:        reviewStore,
		history:        store.(releaseHistoryStore),
		reviewTasks:    taskLister,
		customFieldKey: DefaultCustomFieldKey,
		now:            time.Now,
		releasePolicy:  DefaultReleasePolicyConfig(),
		operations:     make(map[string]*performerOperationLock),
	}
	if err := service.initCheckTracking(); err != nil {
		return nil, err
	}
	return service, nil
}

func (s *Service) SetTaskCreator(creator TaskCreator) {
	if s == nil {
		return
	}
	s.taskCreator = creator
	s.reviewTasks, _ = creator.(ReviewTaskLister)
}

func (s *Service) SetEventPublisher(publisher PerformerSubscriptionEventPublisher) {
	if s == nil {
		return
	}
	s.eventPublisher = publisher
}

func (s *Service) publishEvent(eventType PerformerSubscriptionEventType, performerID string, state *SubscribedPerformer) {
	if s == nil || s.eventPublisher == nil {
		return
	}
	s.eventPublisher.Publish(&PerformerSubscriptionEvent{Type: eventType, PerformerID: performerID, State: state})
}

func (s *Service) ListSubscribedPerformers(ctx context.Context) ([]SubscribedPerformer, error) {
	performers, err := s.stash.AllPerformers(ctx)
	if err != nil {
		return nil, err
	}

	items := make([]performer.Performer, 0, len(performers))
	for _, performer := range performers {
		item := performerFromStash(performer, s.customFieldKey)
		item.ImagePath = s.proxyStashImage(ctx, item.ImagePath)
		items = append(items, item)
	}
	return s.BuildSubscribedPerformers(ctx, items)
}

func (s *Service) BuildSubscribedPerformers(ctx context.Context, performers []performer.Performer) ([]SubscribedPerformer, error) {
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	records, err := s.historyRecordsLocked(ctx)
	if err != nil {
		return nil, err
	}
	if err := s.reconcileHistoryTasksLocked(ctx, records); err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(performers))
	for _, item := range performers {
		if item.Subscribed {
			ids = append(ids, item.ID)
		}
	}
	checkStates, err := s.store.GetCheckStates(ctx, ids)
	if err != nil {
		return nil, err
	}
	states := make(map[string]*PerformerState, len(checkStates))
	for _, state := range checkStates {
		states[state.PerformerID] = state
	}
	// Preserve the existing degraded-read behavior; the workspace's separate
	// review-count query reports unavailable counts rather than blocking actors.
	reviewCounts, reviewErr := s.reviews.PendingReviewCounts(ctx)
	out := make([]SubscribedPerformer, 0, len(ids))
	for _, item := range performers {
		if !item.Subscribed {
			continue
		}
		state := states[item.ID]
		if state == nil {
			state = &PerformerState{PerformerID: item.ID}
		}
		states[item.ID] = state
		snapshot := buildSubscribedPerformer(item, state)
		applyHistorySummary(&snapshot, records)
		if reviewErr == nil {
			applyReviewCount(&snapshot, reviewCounts)
		}
		out = append(out, snapshot)
	}

	s.applyLatestCheckOutcomes(states)
	for i := range out {
		state := states[out[i].Performer.ID]
		out[i].LastCheckedAt = copyTime(state.LastCheckedAt)
		out[i].LastError = state.LastError
	}

	sort.Slice(out, func(i, j int) bool {
		left := out[i]
		right := out[j]
		if left.LastCheckedAt == nil || right.LastCheckedAt == nil {
			return left.LastCheckedAt != nil
		}
		return left.LastCheckedAt.After(*right.LastCheckedAt)
	})
	return out, nil
}

func (s *Service) SubscribePerformer(ctx context.Context, performerID string) (SubscribedPerformer, error) {
	unlock := s.lockPerformerOperation(performerID)
	defer unlock()
	return s.subscribePerformer(ctx, performerID)
}

func (s *Service) subscribePerformer(ctx context.Context, performerID string) (SubscribedPerformer, error) {
	performer, err := s.stash.UpdatePerformerCustomFields(ctx, performerID, map[string]any{s.customFieldKey: true}, nil)
	if err != nil {
		logging.Errorf("subscription: subscribe performer %s failed: %v", performerID, err)
		return SubscribedPerformer{}, err
	}

	item := performerFromStash(performer, s.customFieldKey)
	item.ImagePath = s.proxyStashImage(ctx, item.ImagePath)
	state, err := s.store.Get(ctx, item.ID)
	if err != nil {
		logging.Errorf("subscription: load state for performer %s after subscribe failed: %v", item.ID, err)
		return SubscribedPerformer{}, err
	}
	if state == nil {
		state = &PerformerState{PerformerID: item.ID}
	}
	if state.Activity.NextCheckAt == nil {
		now := s.now().UTC()
		state.Activity.NextCheckAt = &now
		if err := s.store.InitializeCheckSchedule(ctx, item.ID, now); err != nil {
			return SubscribedPerformer{}, err
		}
	}
	logging.Infof("subscription: subscribed performer %s (%s)", item.ID, item.Name)

	result := buildSubscribedPerformer(item, state)
	s.applyStoredHistorySummary(ctx, &result)
	s.applyStoredReviewSummary(ctx, &result)
	s.publishEvent(PerformerSubscriptionEventCreated, item.ID, &result)
	return result, nil
}

func (s *Service) UnsubscribePerformer(ctx context.Context, performerID string) error {
	unlock := s.lockPerformerOperation(performerID)
	defer unlock()
	return s.unsubscribePerformer(ctx, performerID)
}

func (s *Service) unsubscribePerformer(ctx context.Context, performerID string) error {
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	if _, err := s.historyRecordsLocked(ctx); err != nil {
		return err
	}
	if _, err := s.stash.UpdatePerformerCustomFields(ctx, performerID, nil, []string{s.customFieldKey}); err != nil {
		logging.Errorf("subscription: unsubscribe performer %s failed: %v", performerID, err)
		return err
	}
	if err := s.store.Delete(ctx, performerID); err != nil {
		logging.Errorf("subscription: delete state for performer %s failed: %v", performerID, err)
		return err
	}
	s.publishEvent(PerformerSubscriptionEventDeleted, performerID, nil)
	logging.Infof("subscription: unsubscribed performer %s", performerID)
	return nil
}

// RefreshSubscribedPerformer preserves the synchronous compatibility contract.
// Deprecated: use StartSubscriptionCheck for tracked background execution.
func (s *Service) RefreshSubscribedPerformer(ctx context.Context, performerID string) (result SubscribedPerformer, resultErr error) {
	ids, err := normalizeCheckID(performerID)
	if err != nil {
		return result, err
	}
	performerID = ids[0]
	ctx, _, owner, err := s.beginCheck(ctx, "SINGLE", ids, "MANUAL")
	if err != nil {
		return result, err
	}
	if owner {
		defer func() { s.finishCheck(ctx, resultErr) }()
	}
	return s.executeCheckItem(ctx, performerID)
}

// All manual and scheduled entry points share the same per-item execution.
// Subscription eligibility belongs to admission, never to an admitted item.
func (s *Service) executeCheckItem(ctx context.Context, performerID string) (result SubscribedPerformer, resultErr error) {
	details := &CheckDetails{Version: 1, Phase: "CATALOG", CatalogStatus: "RUNNING"}
	ctx = context.WithValue(ctx, checkDetailsContextKey{}, details)
	if err := s.startCheckItem(ctx, performerID); err != nil {
		return result, err
	}
	defer func() {
		status, message := "SUCCEEDED", result.LastError
		if resultErr != nil {
			message = resultErr.Error()
		}
		if message != "" {
			status = "FAILED"
		}
		if errors.Is(resultErr, errCheckPerformerNotFound) {
			status, message = "SKIPPED", PerformerBatchReasonPerformerNotFound
		}
		if ctx.Err() != nil && status == "FAILED" {
			status = "INTERRUPTED"
		}
		if details.CatalogStatus == "RUNNING" && message != "" {
			details.CatalogStatus = "FAILED"
			details.CatalogErrorCode = releaseFailureCode(resultErr)
		}
		if status == "SUCCEEDED" || status == "SKIPPED" {
			details.Phase = "FINISHED"
		}
		if err := s.finishCheckItem(ctx, performerID, result.Performer.Name, status, message, details); err != nil && resultErr == nil {
			resultErr = err
		}
	}()
	unlock := s.lockPerformerOperation(performerID)
	defer unlock()
	started := s.now().UTC()
	result, resultErr = s.refreshSubscribedPerformer(ctx, performerID)
	finalCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	scheduleErr := resultErr
	if scheduleErr == nil && result.LastError != "" {
		scheduleErr = errors.New(result.LastError)
	}
	state, err := s.recordCheckSchedule(finalCtx, performerID, started, scheduleErr)
	if err != nil {
		return result, err
	}
	if state != nil {
		result.Activity = state.Activity
		result.LastCheckedAt = state.LastCheckedAt
		result.LastError = state.LastError
	}
	if result.Performer.ID != "" {
		s.publishEvent(PerformerSubscriptionEventUpdated, performerID, &result)
	}
	return result, resultErr
}

func (s *Service) refreshSubscribedPerformer(ctx context.Context, performerID string) (SubscribedPerformer, error) {
	logging.Infof("subscription: refresh started for performer %s", performerID)
	performer, err := s.stash.FindPerformerByID(ctx, performerID)
	if err != nil {
		logging.Errorf("subscription: load performer %s failed: %v", performerID, err)
		return SubscribedPerformer{}, err
	}
	if performer == nil {
		return SubscribedPerformer{}, fmt.Errorf("%w: %q", errCheckPerformerNotFound, performerID)
	}

	if err := s.updateCheck(ctx, func(run *CheckRun) {
		for i := range run.Items {
			if run.Items[i].PerformerID == performerID {
				run.Items[i].Name = performer.Name
			}
		}
	}); err != nil {
		return SubscribedPerformer{}, err
	}
	item := performerFromStash(performer, s.customFieldKey)
	item.ImagePath = s.proxyStashImage(ctx, item.ImagePath)
	state, err := s.store.Get(ctx, performerID)
	if err != nil {
		logging.Errorf("subscription: load state for performer %s failed: %v", performerID, err)
		return SubscribedPerformer{}, err
	}
	if state == nil {
		state = &PerformerState{PerformerID: performerID}
	}

	now := s.now().UTC()
	state.LastCheckedAt = &now
	state.LastError = ""
	details := detailsForCheck(ctx)

	releases, err := s.fetchReleases(ctx, performer, state)
	// Save the catalog observation without touching release links or deadlines.
	if state.Activity.ObservedAt != nil && !state.Activity.ObservedAt.Before(now) {
		if saveErr := s.store.SaveActivity(ctx, performerID, state.Activity); saveErr != nil {
			return SubscribedPerformer{}, saveErr
		}
	}
	if err != nil {
		if details != nil {
			details.CatalogStatus = "FAILED"
			details.CatalogErrorCode = releaseFailureCode(err)
		}
		state.LastError = err.Error()
		result := buildSubscribedPerformer(item, state)
		s.applyStoredHistorySummary(ctx, &result)
		s.applyStoredReviewSummary(ctx, &result)
		logging.Errorf("subscription: refresh failed for performer %s: %v", performerID, err)
		if errors.Is(err, errNoMatchingStashBoxMapping) {
			return result, nil
		}
		return result, err
	}
	logging.Infof("subscription: refresh fetched %d releases for performer %s (%s)", len(releases), performerID, performer.Name)
	if details != nil {
		details.CatalogStatus = "SUCCEEDED"
		details.Phase = "RELEASES"
		if err := s.saveCheckDetails(ctx, performerID, details); err != nil {
			return SubscribedPerformer{}, err
		}
	}

	filtered := make([]Release, 0, len(releases))
	for _, release := range releases {
		held, holdErr := s.captureUpcoming(ctx, release, performerID, item.Name)
		if holdErr != nil {
			return SubscribedPerformer{}, holdErr
		}
		if !held {
			filtered = append(filtered, release)
		} else if details != nil {
			details.UpcomingCount++
		}
	}
	releases = filtered
	s.reviewMu.Lock()
	defer s.reviewMu.Unlock()
	reviewRecords, err := s.historyRecordsLocked(ctx)
	if err != nil {
		return SubscribedPerformer{}, err
	}
	tasks, err := s.historyTaskMap(ctx)
	if err != nil {
		return SubscribedPerformer{}, err
	}
	historical := failedHistoryForPerformer(reviewRecords, performerID)
	if err := s.reconcileHistoryTasks(ctx, reviewRecords, tasks); err != nil {
		return SubscribedPerformer{}, err
	}

	processed := make(map[string]RecordedRelease, len(state.ProcessedReleases)+len(state.PendingReleases))
	for _, release := range state.ProcessedReleases {
		processed[release.Key] = release
	}
	for _, release := range state.PendingReleases {
		processed[release.Key] = release
	}

	reviewUpdates := make(map[string]releaseHistory)
	existingPending := append([]RecordedRelease(nil), state.PendingReleases...)
	pending := make([]RecordedRelease, 0)
	skippedInLibrary := 0
	for _, release := range releases {
		if existing, exists := reviewRecords[release.Key]; exists {
			if details != nil {
				details.KnownCount++
			}
			if addHistoryPerformer(&existing, performerID, item.Name) {
				reviewUpdates[release.Key] = existing
			}
			reviewRecords[release.Key] = existing
			if _, known := processed[release.Key]; !known {
				if existing.Status == historyDownloaded || existing.Status == historyInLibrary {
					state.ProcessedReleases = append(state.ProcessedReleases, existing.RecordedRelease)
				} else {
					existingPending = append(existingPending, existing.RecordedRelease)
				}
			}
			continue
		}
		if _, exists := processed[release.Key]; exists {
			continue
		}
		inLibrary, err := s.stashSceneExistsForRelease(ctx, release)
		if err != nil {
			return SubscribedPerformer{}, err
		}
		if inLibrary {
			if details != nil {
				details.InLibraryCount++
			}
			skippedInLibrary++
			logging.Infof(
				"subscription: skipped in-library release performer=%s release_key=%s stash_box=%s scene_id=%s",
				performerID,
				release.Key,
				release.Source,
				release.SceneID,
			)
			continue
		}
		record := RecordedRelease{
			Film:           release.Film,
			Key:            release.Key,
			Source:         release.Source,
			Title:          release.Title,
			Code:           release.Code,
			Date:           release.Date,
			URL:            release.URL,
			SeenAt:         now,
			PerformerCount: release.PerformerCount,
			PerformerNames: append([]string(nil), release.PerformerNames...),
			Classification: release.Classification,
			Decision:       release.Decision,
			DecisionReason: release.DecisionReason,
		}
		if details != nil {
			details.NewCount++
			if record.Decision == ReleaseDecisionQueued {
				details.ReviewCount++
			}
			if record.Decision == ReleaseDecisionBlocked {
				details.SkippedCount++
			}
		}
		pending = append(pending, record)
		reviewRecords[record.Key] = releaseHistory{RecordedRelease: record, SceneID: release.SceneID, ImageURL: release.ImageURL,
			Status: historyRecordStatus(record, false), Performers: []ReviewPerformer{{ID: performerID, Name: item.Name}}}
		reviewUpdates[record.Key] = reviewRecords[record.Key]
	}
	if len(pending) > 0 {
		logging.Infof("subscription: detected %d new releases for performer %s (%s)", len(pending), performerID, performer.Name)
	}

	archive := make([]releaseHistory, 0, len(reviewUpdates))
	for _, record := range reviewUpdates {
		archive = append(archive, record)
	}
	for _, h := range archive {
		if err := s.ensureManualReview(ctx, h); err != nil {
			return SubscribedPerformer{}, err
		}
	}
	if err := s.history.PutReleaseHistory(ctx, archive); err != nil {
		return SubscribedPerformer{}, err
	}

	reviewUpdates = make(map[string]releaseHistory)
	if s.taskCreator != nil {
		nextPending := append([]RecordedRelease(nil), existingPending...)
		for i := range pending {
			if pending[i].Decision != ReleaseDecisionDownloaded {
				if details != nil {
					review := reviewRecords[pending[i].Key]
					details.add(review, "NEW_RELEASE", string(review.Status))
				}
				nextPending = append(nextPending, pending[i])
				continue
			}
			review := reviewRecords[pending[i].Key]
			if err := s.queueHistoryTaskLocked(ctx, &review, tasks); err != nil {
				s.failReleaseHistory(&review, err)
				if details != nil {
					details.CreationFailedCount++
					details.add(review, "NEW_RELEASE", "FAILED")
				}
				reviewRecords[pending[i].Key] = review
				reviewUpdates[pending[i].Key] = review
				logging.Errorf("subscription: auto-download failed for performer %s code %q: %v", performerID, pending[i].Code, err)
				nextPending = append(nextPending, pending[i])
				continue
			}
			if details != nil {
				if review.Status == historyInLibrary {
					details.InLibraryCount++
				} else {
					details.QueuedCount++
				}
				details.add(review, "NEW_RELEASE", string(review.Status))
			}
			if review.TaskID != "" {
				logging.Infof("subscription: auto-download associated task %s for performer %s code %q", review.TaskID, performerID, pending[i].Code)
			}
			reviewRecords[pending[i].Key] = review
			reviewUpdates[pending[i].Key] = review
			state.ProcessedReleases = append([]RecordedRelease{review.RecordedRelease}, state.ProcessedReleases...)
		}
		state.PendingReleases = nextPending
	} else {
		state.PendingReleases = append(existingPending, pending...)
		if len(pending) > 0 {
			logging.Infof("subscription: queued %d pending releases for performer %s (%s)", len(pending), performerID, performer.Name)
		}
	}
	if err := s.retryCheckReleases(ctx, performerID, historical, reviewRecords, reviewUpdates, details); err != nil {
		return SubscribedPerformer{}, err
	}
	// Reconcile snapshots after retries, so task links and pending counts reflect
	// the decisions made in this check immediately.
	nextPending := make([]RecordedRelease, 0, len(state.PendingReleases))
	for _, release := range state.PendingReleases {
		review := reviewRecords[release.Key]
		if review.Status == historyDownloaded || review.Status == historyInLibrary {
			state.ProcessedReleases = append(state.ProcessedReleases, review.RecordedRelease)
		} else {
			if review.Key != "" {
				nextPending = append(nextPending, review.RecordedRelease)
			} else {
				nextPending = append(nextPending, release)
			}
		}
	}
	state.PendingReleases = nextPending

	archive = archive[:0]
	for _, record := range reviewUpdates {
		archive = append(archive, record)
	}
	for _, h := range archive {
		if err := s.ensureManualReview(ctx, h); err != nil {
			return SubscribedPerformer{}, err
		}
	}
	if err := s.history.PutReleaseHistory(ctx, archive); err != nil {
		return SubscribedPerformer{}, err
	}
	state.ProcessedReleases = trimRecordedReleases(state.ProcessedReleases, 25)
	state.PendingReleases = trimRecordedReleases(state.PendingReleases, 25)
	if err := s.store.Put(ctx, state); err != nil {
		logging.Errorf("subscription: persist state for performer %s failed: %v", performerID, err)
		return SubscribedPerformer{}, err
	}
	logging.Infof(
		"subscription: refresh completed for performer %s (%s), processed=%d pending=%d skipped_in_library=%d",
		performerID,
		performer.Name,
		len(state.ProcessedReleases),
		len(state.PendingReleases),
		skippedInLibrary,
	)
	result := buildSubscribedPerformer(item, state)
	s.applyStoredHistorySummary(ctx, &result)
	s.applyStoredReviewSummary(ctx, &result)
	return result, nil
}

func (s *Service) RefreshAll(ctx context.Context) (result []SubscribedPerformer, resultErr error) {
	ctx, _, owner, err := s.beginCheck(ctx, "ALL", nil, "MANUAL")
	if err != nil {
		return nil, err
	}
	if owner {
		defer func() { s.finishCheck(ctx, resultErr) }()
	}
	items, err := s.ListSubscribedPerformers(ctx)
	if err != nil {
		logging.Errorf("subscription: list subscribed performers failed: %v", err)
		return nil, err
	}
	if err := s.checkItems(ctx, items); err != nil {
		return nil, err
	}
	logging.Infof("subscription: refresh all started for %d performers", len(items))

	out := make([]SubscribedPerformer, 0, len(items))
	for _, item := range items {
		if err := ctx.Err(); err != nil {
			return out, err
		}
		refreshed, refreshErr := s.RefreshSubscribedPerformer(ctx, item.Performer.ID)
		if refreshErr != nil {
			out = append(out, refreshed)
			continue
		}
		out = append(out, refreshed)
	}
	logging.Infof("subscription: refresh all completed for %d performers", len(out))
	return out, nil
}

func (s *Service) fetchReleases(ctx context.Context, performer *stashgraphql.PerformerFragment, state *PerformerState) ([]Release, error) {
	if s.metadata == nil || len(s.metadata.Endpoints()) == 0 {
		return nil, errors.New("subscription: no stash-box endpoints configured in Stash")
	}

	target, err := s.metadata.ResolvePerformerWithPolicy(ctx, performer, metadata.RequireFresh)
	if err != nil {
		if errors.Is(err, metadata.ErrNoPerformerMapping) {
			return nil, errNoMatchingStashBoxMapping
		}
		return nil, err
	}
	if target == nil {
		return nil, fmt.Errorf("subscription: no stash-box performer match for %q", performer.Name)
	}

	source := "stash-box:" + target.Endpoint
	keyPrefix := "stashbox:" + endpointKey(target.Endpoint) + ":"
	strategy := selectReleaseFetchStrategy(state)
	policy := s.currentReleasePolicy()
	now := s.now()
	knownReleaseKeys := recordedReleaseKeys(state)
	seenSceneIDs := make(map[string]struct{})
	seenReleaseKeys := make(map[string]struct{})
	releases := make([]Release, 0, releaseQueryPerPage)
	stats := releaseFetchStats{}
	details := detailsForCheck(ctx)
	if details != nil {
		details.CatalogSource, details.CatalogMode = target.Endpoint, string(strategy.mode)
		defer func() {
			details.CatalogPages, details.CatalogPagesWithResults = stats.pagesRequested, stats.pagesWithResult
			details.CatalogReleases, details.CatalogStopReason = len(releases), stats.stopReason
		}()
	}

	sample := newActivitySample(now, s.timezone())
	releaseDone := false
	var releaseErr error
	for page := 1; page <= releaseQueryBackfillMaxPages; page++ {
		stats.pagesRequested++
		var scenes []*stashboxgraphql.SceneFragment
		complete := false
		if s.metadata.HasCache() {
			cachePolicy := metadata.RequireFresh
			if page == 1 {
				cachePolicy = metadata.RefreshHead
			}
			cached, err := s.metadata.LoadPerformerScenes(ctx, target, page*strategy.perPage, cachePolicy)
			if err != nil {
				return nil, err
			}
			start := min((page-1)*strategy.perPage, len(cached.Scenes))
			end := min(start+strategy.perPage, len(cached.Scenes))
			scenes = cached.Scenes[start:end]
			complete = cached.Complete && end >= len(cached.Scenes)
		} else {
			var err error
			scenes, err = target.Client.QueryScenes(ctx, stashboxgraphql.SceneQueryInput{
				Performers: &stashboxgraphql.MultiIDCriterionInput{Value: []string{target.Performer.ID}, Modifier: stashboxgraphql.CriterionModifierIncludes},
				Page:       page, PerPage: strategy.perPage, Direction: stashboxgraphql.SortDirectionEnumDesc, Sort: stashboxgraphql.SceneSortEnumDate,
			})
			if err != nil {
				return nil, err
			}
		}
		complete = complete || len(scenes) == 0
		if details != nil {
			details.CatalogScenes += len(scenes)
		}
		ratingScenes := make([]*stashboxgraphql.SceneFragment, 0, len(scenes))
		for _, scene := range scenes {
			if _, matched := releasePerformerNames(target.Performer, scene); matched {
				ratingScenes = append(ratingScenes, scene)
			} else {
				sample.invalidMembership = true
			}
		}
		sample.observe(ratingScenes, complete)
		if len(scenes) == 0 {
			stats.stopReason = "empty_page"
			break
		}
		if releaseDone {
			if complete || sample.sufficient(now) {
				break
			}
			continue
		}
		stats.pagesWithResult++

		pageHasUniqueScene := false
		pageReleaseCount := 0
		pageKnownReleaseCount := 0
		pageDownloadCandidateCount := 0
		pageDateBoundaryHitCount := 0

		for _, scene := range scenes {
			if scene == nil {
				continue
			}
			if _, exists := seenSceneIDs[scene.ID]; exists {
				continue
			}
			seenSceneIDs[scene.ID] = struct{}{}
			pageHasUniqueScene = true

			evaluation, matched := evaluateReleasePolicy(policy, now, target.Performer, scene)
			if !matched {
				continue
			}
			code := strings.TrimSpace(stringValue(scene.Code))
			if code == "" && releasedate.Check(stringValue(scene.Date), now, s.timezone()) != releasedate.ErrNotReleased {
				releaseErr = fmt.Errorf("subscription: stash-box scene %q is missing code", scene.ID)
				continue
			}
			pageReleaseCount++
			release := Release{
				Film:           metadata.FilmSnapshot(target.Endpoint, scene),
				SceneID:        scene.ID,
				Key:            keyPrefix + scene.ID,
				Source:         source,
				Title:          stringValue(scene.Title),
				Code:           code,
				Date:           stringValue(scene.Date),
				PerformerCount: evaluation.PerformerCount,
				PerformerNames: append([]string(nil), evaluation.PerformerNames...),
				Classification: evaluation.Classification,
				Decision:       evaluation.Decision,
				DecisionReason: evaluation.DecisionReason,
			}
			if len(scene.Images) > 0 && scene.Images[0] != nil {
				release.ImageURL = s.proxyImage(ctx, imagecache.SourceStashBox, target.Endpoint, scene.Images[0].URL, s.metadata.APIKey(target.Endpoint))
			}
			if len(scene.Urls) > 0 && scene.Urls[0] != nil {
				release.URL = scene.Urls[0].URL
			}
			if _, exists := seenReleaseKeys[release.Key]; !exists && !releaseDone && page <= strategy.maxPages {
				seenReleaseKeys[release.Key] = struct{}{}
				releases = append(releases, release)
			}
			if _, exists := knownReleaseKeys[release.Key]; exists {
				pageKnownReleaseCount++
			}
			if candidate, hitBoundary := releaseDateBoundaryCandidate(policy, now, target.Performer, scene, evaluation); candidate {
				pageDownloadCandidateCount++
				if hitBoundary {
					pageDateBoundaryHitCount++
				}
			}
		}

		if !pageHasUniqueScene {
			stats.stopReason = "repeated_page"
			break
		}
		if pageReleaseCount == 0 {
			releaseDone = true
			stats.stopReason = "empty_page"
		}
		if strategy.mode == releaseFetchModePoll {
			if page > 1 && pageKnownReleaseCount == pageReleaseCount {
				stats.stopReason = "known_release_boundary"
				releaseDone = true
			}
			if pageDownloadCandidateCount > 0 && pageDateBoundaryHitCount == pageDownloadCandidateCount {
				stats.stopReason = "release_date_boundary"
				releaseDone = true
			}
		}
		if page >= strategy.maxPages {
			releaseDone = true
		}
		if complete || (releaseDone && sample.sufficient(now)) {
			break
		}
	}
	observed := sample.snapshot(now.UTC())
	observed.NextCheckAt, observed.Failures = state.Activity.NextCheckAt, state.Activity.Failures
	state.Activity = observed
	if stats.stopReason == "" {
		stats.stopReason = "max_pages_reached"
	}
	logging.Infof(
		"subscription: fetched releases performer=%s stash_box=%s mode=%s pages_requested=%d pages_with_results=%d releases=%d stop_reason=%s",
		performer.ID,
		target.Endpoint,
		strategy.mode,
		stats.pagesRequested,
		stats.pagesWithResult,
		len(releases),
		stats.stopReason,
	)
	return releases, releaseErr
}

func (s *Service) SetReleasePolicy(policy ReleasePolicyConfig) {
	if s == nil {
		return
	}
	s.policyMu.Lock()
	s.releasePolicy = policy.Effective()
	s.policyMu.Unlock()
}

func (s *Service) currentReleasePolicy() ReleasePolicyConfig {
	if s == nil {
		return DefaultReleasePolicyConfig()
	}
	s.policyMu.RLock()
	policy := s.releasePolicy
	s.policyMu.RUnlock()
	return policy.Effective()
}

func endpointKey(endpoint string) string {
	return strings.ReplaceAll(strings.ReplaceAll(strings.TrimSpace(strings.ToLower(endpoint)), "/", "_"), ":", "_")
}

func performerFromStash(raw *stashgraphql.PerformerFragment, customFieldKey string) performer.Performer {
	if raw == nil {
		return performer.Performer{}
	}

	return performer.Performer{
		ID:         raw.ID,
		Name:       raw.Name,
		AliasList:  append([]string(nil), raw.AliasList...),
		Favorite:   raw.Favorite,
		ImagePath:  derefString(raw.ImagePath),
		SceneCount: raw.SceneCount,
		Subscribed: performer.IsSubscribed(raw.CustomFields, customFieldKey),
	}
}

func buildSubscribedPerformer(performer performer.Performer, state *PerformerState) SubscribedPerformer {
	item := SubscribedPerformer{
		Performer: performer,
	}
	if state == nil {
		return item
	}

	item.Activity = state.Activity
	item.LastCheckedAt = state.LastCheckedAt
	item.LastError = state.LastError
	item.PendingReleaseCount = len(state.PendingReleases)
	item.ProcessedReleaseCount = len(state.ProcessedReleases)
	item.RecentReleases = append([]RecordedRelease(nil), state.PendingReleases...)
	item.RecentReleases = append(item.RecentReleases, state.ProcessedReleases...)
	item.RecentReleases = trimRecordedReleases(item.RecentReleases, 10)
	return item
}

func derefString(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func normalize(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}

func buildReleaseCode(code, _ string) string {
	return strings.TrimSpace(code)
}

func selectReleaseFetchStrategy(state *PerformerState) releaseFetchStrategy {
	if state == nil || (len(state.ProcessedReleases) == 0 && len(state.PendingReleases) == 0) {
		return releaseFetchStrategy{
			mode:     releaseFetchModeBackfill,
			perPage:  releaseQueryPerPage,
			maxPages: releaseQueryBackfillMaxPages,
		}
	}
	return releaseFetchStrategy{
		mode:     releaseFetchModePoll,
		perPage:  releaseQueryPerPage,
		maxPages: releaseQueryPollMaxPages,
	}
}

func recordedReleaseKeys(state *PerformerState) map[string]struct{} {
	if state == nil {
		return map[string]struct{}{}
	}
	out := make(map[string]struct{}, len(state.ProcessedReleases)+len(state.PendingReleases))
	for _, release := range state.ProcessedReleases {
		out[release.Key] = struct{}{}
	}
	for _, release := range state.PendingReleases {
		out[release.Key] = struct{}{}
	}
	return out
}

func (s *Service) stashSceneExistsForRelease(ctx context.Context, release Release) (bool, error) {
	sceneID := strings.TrimSpace(release.SceneID)
	source := strings.TrimSpace(release.Source)
	if sceneID == "" || !strings.HasPrefix(source, "stash-box:") {
		return false, nil
	}
	endpoint := strings.TrimPrefix(source, "stash-box:")
	scenes, err := s.stash.FindScenes(ctx, &stashgraphql.SceneFilterType{
		StashIDEndpoint: &stashgraphql.StashIDCriterionInput{
			Endpoint: stringPointer(endpoint),
			StashID:  stringPointer(sceneID),
			Modifier: stashgraphql.CriterionModifierEquals,
		},
	}, &stashgraphql.FindFilterType{
		Page:    intPointer(1),
		PerPage: intPointer(1),
	})
	if err != nil {
		return false, fmt.Errorf("subscription: check stash library for release %q: %w", release.Key, err)
	}
	return len(scenes) > 0, nil
}

func trimRecordedReleases(items []RecordedRelease, limit int) []RecordedRelease {
	if len(items) <= limit {
		return items
	}
	return append([]RecordedRelease(nil), items[:limit]...)
}

func stringValue(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func stringPointer(value string) *string { return &value }
func intPointer(value int) *int          { return &value }
