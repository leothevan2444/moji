package subscription

import "time"

type ReviewStatus string

const (
	ReviewPending  ReviewStatus = "PENDING"
	ReviewApproved ReviewStatus = "APPROVED"
	ReviewRejected ReviewStatus = "REJECTED"
	ReviewResolved ReviewStatus = "RESOLVED"
)

type ReviewPerformer struct {
	ID, Name     string
	PendingCount int
}

// TaskID and InLibrary are current query projections, never persisted in a review.
type ReleaseReview struct {
	RecordedRelease
	SceneID, ImageURL  string
	Status             ReviewStatus
	Performers         []ReviewPerformer
	PerformerLinks     []PerformerLink
	UpdatedAt          time.Time
	Error, FailureCode string
	InLibrary          bool
}
type ReleaseReviewQuery struct {
	Search                             string
	Key, View, Reason, Sort, Direction string
	PerformerIDs                       []string
	Status                             ReviewStatus
	Page, PageSize                     int
}
type ReleaseReviewPage struct {
	Items                                                                           []ReleaseReview
	Performers                                                                      []ReviewPerformer
	TotalCount, PendingCount, FailedCount, HistoryCount, Page, PageSize, TotalPages int
}
type ReviewAction string

const (
	ReviewDownload   ReviewAction = "DOWNLOAD"
	ReviewReject     ReviewAction = "REJECT"
	ReviewReconsider ReviewAction = "RECONSIDER"
)

type ReleaseReviewResult struct {
	Key, Outcome, ReasonCode string
	Release                  *ReleaseReview
}
type ReleaseReviewPayload struct {
	Results                                   []ReleaseReviewResult
	SucceededCount, SkippedCount, FailedCount int
}
