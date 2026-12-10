package graphqlapi

import (
	"context"
	"testing"

	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/subscription"
)

type statesAPIService struct {
	workspaceSubscriptionService
	ids []string
}

func (s *statesAPIService) PerformerSubscriptionStates(_ context.Context, ids []string) ([]subscription.PerformerSubscriptionState, error) {
	s.ids = ids
	return []subscription.PerformerSubscriptionState{{PerformerID: "1", Exists: true, Subscribed: true}, {PerformerID: "missing"}}, nil
}
func TestPerformerSubscriptionStatesGraphQLContract(t *testing.T) {
	s := &statesAPIService{}
	r := NewResolver(nil, nil, nil, "test")
	r.PerformerSubscription = s
	var result struct {
		Data struct {
			States []*model.PerformerSubscriptionState `json:"performerSubscriptionStates"`
		}
		Errors []any
	}
	executeGraphQLInto(t, r, `{performerSubscriptionStates(ids:["1","missing"]){performerId exists subscribed lastCheckedAt nextCheckAt pendingReviewCount activity{id evaluationStatus value rank}}}`, &result)
	if len(result.Errors) != 0 || len(result.Data.States) != 2 || len(s.ids) != 2 {
		t.Fatalf("invalid batch result: %+v", result)
	}
	if !result.Data.States[0].Subscribed || result.Data.States[1].Exists || result.Data.States[1].PendingReviewCount != nil || result.Data.States[1].Activity.EvaluationStatus != model.ActivityEvaluationStatusNotChecked {
		t.Fatal("unknown/missing semantics lost")
	}
}
