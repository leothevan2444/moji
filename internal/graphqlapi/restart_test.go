package graphqlapi

import (
	"context"
	"testing"

	"github.com/leothevan2444/moji/internal/taskruntime"
)

type restartRuntime struct {
	fakeTaskRuntime
	restartedID string
}

func (r *restartRuntime) RestartTaskSourcing(_ context.Context, id string, _ taskruntime.StashScanner) (*taskruntime.Task, error) {
	r.restartedID = id
	return &taskruntime.Task{ID: id, Code: "SNOS-184", Stage: taskruntime.TaskStageSourcing, StageStatus: taskruntime.TaskStageStatusPending}, nil
}

func TestRestartSourcingGraphQLReturnsOriginalTaskAtAutomaticSelection(t *testing.T) {
	runtime := &restartRuntime{}
	r := NewResolver(nil, runtime, nil, "test")
	var response struct {
		Data struct {
			RestartTaskSourcing struct {
				ID, Stage, StageStatus, StageErrorCode string
				Progress                               float64
				Files                                  []any
				StashSceneIDs                          []string
				TorrentHash                            *string
			}
		}
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, r, "mutation { restartTaskSourcing(id:\"task-184\") { id stage stageStatus stageErrorCode progress files { index } stashSceneIds torrentHash } }", &response)
	got := response.Data.RestartTaskSourcing
	if len(response.Errors) > 0 || runtime.restartedID != "task-184" || got.ID != "task-184" || got.Stage != "SOURCING" || got.StageStatus != "PENDING" || got.StageErrorCode != "" || got.Progress != 0 || len(got.Files) != 0 || len(got.StashSceneIDs) != 0 || got.TorrentHash != nil {
		t.Fatalf("unexpected restart response: %+v", response)
	}
}

func (r *restartRuntime) SelectTaskReportCandidate(_ context.Context, id, reportID, candidateID string, revision int64) (*taskruntime.Task, error) {
	if id != "task" || reportID != "round" || candidateID != "b" || revision != 4 {
		return nil, taskruntime.ErrTaskRevisionConflict
	}
	return &taskruntime.Task{ID: id, Code: "TEST-100", Stage: taskruntime.TaskStageDownloading, StageStatus: taskruntime.TaskStageStatusPending, SelectedResourceID: "b", SelectionReportJSON: `{"version":4,"id":"round","selectedIndex":0,"candidates":[{"candidateId":"a","facts":{"title":"same"}},{"candidateId":"b","facts":{"title":"same"}}]}`}, nil
}
func TestReportChoiceMutation(t *testing.T) {
	r := NewResolver(nil, &restartRuntime{}, nil, "test")
	var response struct {
		Data struct {
			SelectTaskReportCandidate struct {
				SelectionReport struct {
					CanSelect   bool
					Evaluations []struct{ Selected, Recommended bool }
				}
			}
		}
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, r, `mutation {selectTaskReportCandidate(id:"task",reportId:"round",candidateId:"b",expectedRevision:4){selectionReport{canSelect evaluations{selected recommended}}}}`, &response)
	report := response.Data.SelectTaskReportCandidate.SelectionReport
	if len(response.Errors) != 0 || !report.CanSelect || len(report.Evaluations) != 2 || !report.Evaluations[0].Recommended || report.Evaluations[0].Selected || !report.Evaluations[1].Selected {
		t.Fatalf("wrong projection: %+v", response)
	}
}
