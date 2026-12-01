package subscription

import (
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/config"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

func TestEvaluateReleasePolicySoloBehavior(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"}
	scene := releasePolicyScene("scene-1", target, &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"})

	evaluation, matched := evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorBlock,
		GroupBehavior:          config.SubscriptionReleaseBehaviorDownload,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorDownload,
		MaxGroupPerformerCount: 3,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if !matched {
		t.Fatalf("expected target performer to match")
	}
	if evaluation.Classification != ReleaseClassificationSolo {
		t.Fatalf("expected solo classification, got %s", evaluation.Classification)
	}
	if evaluation.Decision != ReleaseDecisionBlocked || evaluation.DecisionReason != "solo_behavior_block" {
		t.Fatalf("unexpected solo evaluation: %+v", evaluation)
	}
}

func TestVRPolicyUsesOnlyCodeAndCannotRelaxOtherPolicies(t *testing.T) {
	for _, tc := range []struct {
		name, code, title     string
		vr, solo, compilation config.SubscriptionReleaseBehavior
		want                  ReleaseDecision
		wantReason            string
	}{
		{name: "default review", code: "ABC-VR-123", want: ReleaseDecisionQueued, wantReason: "vr_behavior_review"},
		{name: "explicit download", code: "ABC-VR-123", vr: config.SubscriptionReleaseBehaviorDownload, want: ReleaseDecisionDownloaded},
		{name: "skip", code: "ABC-VR-123", vr: config.SubscriptionReleaseBehaviorBlock, want: ReleaseDecisionBlocked, wantReason: "vr_behavior_block"},
		{name: "case insensitive", code: "abc-vr-123", want: ReleaseDecisionQueued},
		{name: "substring anywhere", code: "ABCVR123", want: ReleaseDecisionQueued},
		{name: "title and tags alone do not qualify", code: "ABC-123", title: "VR movie", vr: config.SubscriptionReleaseBehaviorBlock, want: ReleaseDecisionDownloaded},
		{name: "missing code is not VR", title: "VR movie", vr: config.SubscriptionReleaseBehaviorBlock, want: ReleaseDecisionDownloaded},
		{name: "solo skip wins over VR download", code: "ABC-VR-123", solo: config.SubscriptionReleaseBehaviorBlock, vr: config.SubscriptionReleaseBehaviorDownload, want: ReleaseDecisionBlocked},
		{name: "solo skip wins over VR review", code: "ABC-VR-123", solo: config.SubscriptionReleaseBehaviorBlock, vr: config.SubscriptionReleaseBehaviorReview, want: ReleaseDecisionBlocked},
		{name: "solo review wins over VR download", code: "ABC-VR-123", solo: config.SubscriptionReleaseBehaviorReview, vr: config.SubscriptionReleaseBehaviorDownload, want: ReleaseDecisionQueued},
		{name: "VR skip wins over solo review", code: "ABC-VR-123", solo: config.SubscriptionReleaseBehaviorReview, vr: config.SubscriptionReleaseBehaviorBlock, want: ReleaseDecisionBlocked},
		{name: "compilation skip wins", code: "ABC-VR-123", title: "compilation", compilation: config.SubscriptionReleaseBehaviorBlock, vr: config.SubscriptionReleaseBehaviorDownload, want: ReleaseDecisionBlocked},
		{name: "VR review restricts compilation", code: "ABC-VR-123", title: "compilation", compilation: config.SubscriptionReleaseBehaviorDownload, vr: config.SubscriptionReleaseBehaviorReview, want: ReleaseDecisionQueued},
	} {
		t.Run(tc.name, func(t *testing.T) {
			target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor"}
			scene := releasePolicyScene("s1", target, target)
			scene.Date = stringPointer("2026-01-01")
			scene.Code, scene.Title = stringPointer(tc.code), stringPointer(tc.title)
			scene.Tags = []*stashboxgraphql.TagFragment{{ID: "vr", Name: "VR"}}
			policy := config.DefaultSubscriptionReleasePolicyConfig()
			policy.VRBehavior = tc.vr
			if tc.solo != "" {
				policy.SoloBehavior = tc.solo
			}
			if tc.compilation != "" {
				policy.CompilationBehavior = tc.compilation
			}
			evaluation, matched := evaluateReleasePolicy(policy, time.Now(), target, scene)
			if !matched || evaluation.Decision != tc.want {
				t.Fatalf("got %+v (matched %v), want %s", evaluation, matched, tc.want)
			}
			if tc.wantReason != "" && evaluation.DecisionReason != tc.wantReason {
				t.Fatalf("reason = %q, want %q", evaluation.DecisionReason, tc.wantReason)
			}
		})
	}
}

func TestEvaluateReleasePolicyGroupBehaviorCoversLargeGroup(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"}
	scene := releasePolicyScene(
		"scene-2",
		target,
		&stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"},
		&stashboxgraphql.PerformerFragment{ID: "p2", Name: "Actor B"},
		&stashboxgraphql.PerformerFragment{ID: "p3", Name: "Actor C"},
		&stashboxgraphql.PerformerFragment{ID: "p4", Name: "Actor D"},
	)

	evaluation, matched := evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorDownload,
		GroupBehavior:          config.SubscriptionReleaseBehaviorReview,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorBlock,
		MaxGroupPerformerCount: 3,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if !matched {
		t.Fatalf("expected target performer to match")
	}
	if evaluation.Classification != ReleaseClassificationLargeGroup {
		t.Fatalf("expected large-group classification, got %s", evaluation.Classification)
	}
	if evaluation.Decision != ReleaseDecisionQueued || evaluation.DecisionReason != "group_behavior_review" {
		t.Fatalf("unexpected group evaluation: %+v", evaluation)
	}
}

func TestEvaluateReleasePolicyCompilationBehavior(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"}
	title := "BEST anthology"
	scene := releasePolicyScene("scene-3", target, &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"})
	scene.Title = &title

	evaluation, matched := evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorDownload,
		GroupBehavior:          config.SubscriptionReleaseBehaviorDownload,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorBlock,
		MaxGroupPerformerCount: 3,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if !matched {
		t.Fatalf("expected target performer to match")
	}
	if evaluation.Classification != ReleaseClassificationCompilationLike {
		t.Fatalf("expected compilation classification, got %s", evaluation.Classification)
	}
	if evaluation.Decision != ReleaseDecisionBlocked || evaluation.DecisionReason != "compilation_behavior_block" {
		t.Fatalf("unexpected compilation evaluation: %+v", evaluation)
	}
}

func TestEvaluateReleasePolicyUnknownMetadataAlwaysReviews(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"}
	scene := &stashboxgraphql.SceneFragment{ID: "scene-4"}

	evaluation, matched := evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorDownload,
		GroupBehavior:          config.SubscriptionReleaseBehaviorBlock,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorBlock,
		MaxGroupPerformerCount: 3,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if matched {
		t.Fatalf("expected unmatched target when performer metadata is absent")
	}

	scene.Performers = []*stashboxgraphql.PerformerAppearanceFragment{{Performer: &stashboxgraphql.PerformerFragment{ID: "p1"}}}
	evaluation, matched = evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorDownload,
		GroupBehavior:          config.SubscriptionReleaseBehaviorBlock,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorBlock,
		MaxGroupPerformerCount: 3,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if !matched {
		t.Fatalf("expected target performer to match")
	}
	if evaluation.Classification != ReleaseClassificationUnknown {
		t.Fatalf("expected unknown classification, got %s", evaluation.Classification)
	}
	if evaluation.Decision != ReleaseDecisionQueued || evaluation.DecisionReason != "metadata_unknown_review" {
		t.Fatalf("unexpected unknown evaluation: %+v", evaluation)
	}
}

func releasePolicyScene(id string, target *stashboxgraphql.PerformerFragment, performers ...*stashboxgraphql.PerformerFragment) *stashboxgraphql.SceneFragment {
	scene := &stashboxgraphql.SceneFragment{ID: id}
	if len(performers) == 0 && target != nil {
		performers = []*stashboxgraphql.PerformerFragment{target}
	}
	scene.Performers = make([]*stashboxgraphql.PerformerAppearanceFragment, 0, len(performers))
	for _, performer := range performers {
		scene.Performers = append(scene.Performers, &stashboxgraphql.PerformerAppearanceFragment{Performer: performer})
	}
	return scene
}

func TestEvaluateReleasePolicyReleaseDateOutOfRangeReviews(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"}
	date := "2020-06-01"
	scene := releasePolicyScene("scene-5", target, target)
	scene.Date = &date

	evaluation, matched := evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorDownload,
		GroupBehavior:          config.SubscriptionReleaseBehaviorDownload,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorDownload,
		MaxGroupPerformerCount: 3,
		ReleaseDateRange:       config.SubscriptionReleaseDateRangeOneYear,
		ReviewOutOfRange:       true,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if !matched {
		t.Fatalf("expected target performer to match")
	}
	if evaluation.Decision != ReleaseDecisionQueued || evaluation.DecisionReason != "release_date_out_of_range_review" {
		t.Fatalf("unexpected date-range evaluation: %+v", evaluation)
	}
}

func TestEvaluateReleasePolicyReleaseDateUnknownReviews(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor A"}
	scene := releasePolicyScene("scene-6", target, target)

	evaluation, matched := evaluateReleasePolicy(config.SubscriptionReleasePolicyConfig{
		SoloBehavior:           config.SubscriptionReleaseBehaviorDownload,
		GroupBehavior:          config.SubscriptionReleaseBehaviorDownload,
		CompilationBehavior:    config.SubscriptionReleaseBehaviorDownload,
		MaxGroupPerformerCount: 3,
		ReleaseDateRange:       config.SubscriptionReleaseDateRangeOneYear,
		ReviewOutOfRange:       true,
	}, time.Date(2026, 7, 8, 0, 0, 0, 0, time.UTC), target, scene)
	if !matched {
		t.Fatalf("expected target performer to match")
	}
	if evaluation.Decision != ReleaseDecisionQueued || evaluation.DecisionReason != "release_date_unknown_review" {
		t.Fatalf("unexpected unknown-date evaluation: %+v", evaluation)
	}
}

func TestOutOfRangeReviewOptionPreservesDateAndPolicyBoundaries(t *testing.T) {
	target := &stashboxgraphql.PerformerFragment{ID: "p1", Name: "Actor"}
	scene := releasePolicyScene("old", target, target)
	old := "2020-01-01"
	scene.Date = &old
	now := time.Date(2026, 11, 30, 0, 0, 0, 0, time.UTC)
	policy := DefaultReleasePolicyConfig()
	policy.ReleaseDateRange = config.SubscriptionReleaseDateRangeOneYear
	for _, review := range []bool{true, false} {
		policy.ReviewOutOfRange = review
		got, _ := evaluateReleasePolicy(policy, now, target, scene)
		want, reason := ReleaseDecisionBlocked, "release_date_out_of_range_block"
		if review {
			want, reason = ReleaseDecisionQueued, "release_date_out_of_range_review"
		}
		if got.Decision != want || got.DecisionReason != reason {
			t.Fatalf("review=%t: %+v", review, got)
		}
		candidate, boundary := releaseDateBoundaryCandidate(policy, now, target, scene, got)
		if !candidate || !boundary {
			t.Fatalf("review=%t must retain catalog boundary: %t %t", review, candidate, boundary)
		}
	}
	policy.ReviewOutOfRange = false
	scene.Date = nil
	got, _ := evaluateReleasePolicy(policy, now, target, scene)
	if got.DecisionReason != "release_date_unknown_review" {
		t.Fatalf("unknown date no longer reviewed: %+v", got)
	}
	scene.Date = &old
	policy.SoloBehavior = config.SubscriptionReleaseBehaviorReview
	got, _ = evaluateReleasePolicy(policy, now, target, scene)
	if got.DecisionReason != "solo_behavior_review" {
		t.Fatalf("other review reason changed: %+v", got)
	}
	title := "Best compilation"
	scene.Title = &title
	policy.CompilationBehavior = config.SubscriptionReleaseBehaviorDownload
	got, _ = evaluateReleasePolicy(policy, now, target, scene)
	if got.Decision != ReleaseDecisionDownloaded {
		t.Fatalf("date range must not apply to compilations: %+v", got)
	}
}
