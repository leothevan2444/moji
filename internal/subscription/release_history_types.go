package subscription

import "time"

type historyStatus string

const (
	historyPending    historyStatus = "PENDING"
	historyDownloaded historyStatus = "DOWNLOADED"
	historySkipped    historyStatus = "SKIPPED"
	historyFailed     historyStatus = "FAILED"
	historyInLibrary  historyStatus = "IN_LIBRARY"
)

type releaseHistory struct {
	RecordedRelease
	SceneID       string
	ImageURL      string
	Status        historyStatus
	Performers    []ReviewPerformer
	Error         string
	FailureCode   string     `json:",omitempty"`
	RetryAttempts int        `json:",omitempty"`
	NextRetryAt   *time.Time `json:",omitempty"`
}
