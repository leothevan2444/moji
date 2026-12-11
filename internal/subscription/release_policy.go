package subscription

import (
	"github.com/leothevan2444/moji/internal/apptime"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/film"
	"github.com/leothevan2444/moji/internal/releasedate"
	stashboxgraphql "github.com/leothevan2444/moji/pkg/stashbox/graphql"
)

const compilationLikePerformerThreshold = 10

var compilationLikeKeywords = []string{
	"総集編",
	"ベスト",
	"best",
	"compilation",
	"anthology",
	"omnibus",
	"highlight",
	"digest",
	"collection",
	"clip",
}

func DefaultReleasePolicyConfig() ReleasePolicyConfig {
	return config.DefaultSubscriptionReleasePolicyConfig()
}

func evaluateReleasePolicy(policy ReleasePolicyConfig, now time.Time, targetPerformer *stashboxgraphql.PerformerFragment, scene *stashboxgraphql.SceneFragment) (ReleaseEvaluation, bool) {
	policy = policy.Effective()
	names, matched := releasePerformerNames(targetPerformer, scene)
	if !matched {
		return ReleaseEvaluation{}, false
	}

	evaluation := ReleaseEvaluation{
		PerformerCount: len(names),
		PerformerNames: append([]string(nil), names...),
		Classification: classifyRelease(scene, names, policy.MaxGroupPerformerCount),
	}

	switch evaluation.Classification {
	case ReleaseClassificationCompilationLike:
		applyBehavior(&evaluation, policy.CompilationBehavior, "compilation_behavior")
	case ReleaseClassificationUnknown:
		evaluation.Decision = ReleaseDecisionQueued
		evaluation.DecisionReason = "metadata_unknown_review"
	default:
		if evaluation.Classification == ReleaseClassificationSolo {
			applyBehavior(&evaluation, policy.SoloBehavior, "solo_behavior")
		} else {
			applyBehavior(&evaluation, policy.GroupBehavior, "group_behavior")
		}
		applyReleaseDateRange(&evaluation, policy, now, scene)
	}
	if evaluation.Decision == ReleaseDecisionDownloaded {
		if err := releasedate.Check(stringValue(scene.Date), now, apptime.DefaultTimezone); err == releasedate.ErrUnknown {
			evaluation.Decision = ReleaseDecisionQueued
			evaluation.DecisionReason = "release_date_unknown_review"
		}
	}
	// VR is determined solely by the release code, independently of the scene's
	// classification. It can restrict, but never relax, another policy decision.
	if film.IsVRCode(stringValue(scene.Code)) {
		vr := ReleaseEvaluation{}
		applyBehavior(&vr, policy.VRBehavior, "vr_behavior")
		if releaseDecisionRestriction(vr.Decision) > releaseDecisionRestriction(evaluation.Decision) {
			evaluation.Decision = vr.Decision
			evaluation.DecisionReason = vr.DecisionReason
		}
	}
	return evaluation, true
}

func releaseDecisionRestriction(decision ReleaseDecision) int {
	switch decision {
	case ReleaseDecisionBlocked:
		return 2
	case ReleaseDecisionQueued:
		return 1
	default:
		return 0
	}
}

func releaseDateBoundaryCandidate(policy ReleasePolicyConfig, now time.Time, targetPerformer *stashboxgraphql.PerformerFragment, scene *stashboxgraphql.SceneFragment, evaluation ReleaseEvaluation) (candidate bool, hitBoundary bool) {
	if scene == nil {
		return false, false
	}
	basePolicy := policy.Effective()
	basePolicy.ReleaseDateRange = config.SubscriptionReleaseDateRangeAll
	baseEvaluation, matched := evaluateReleasePolicy(basePolicy, now, targetPerformer, scene)
	if !matched || baseEvaluation.Decision != ReleaseDecisionDownloaded {
		return false, false
	}
	return true, strings.HasPrefix(evaluation.DecisionReason, "release_date_out_of_range_")
}

func applyBehavior(evaluation *ReleaseEvaluation, behavior config.SubscriptionReleaseBehavior, reasonPrefix string) {
	switch behavior {
	case config.SubscriptionReleaseBehaviorBlock:
		evaluation.Decision = ReleaseDecisionBlocked
		evaluation.DecisionReason = reasonPrefix + "_block"
	case config.SubscriptionReleaseBehaviorReview:
		evaluation.Decision = ReleaseDecisionQueued
		evaluation.DecisionReason = reasonPrefix + "_review"
	default:
		evaluation.Decision = ReleaseDecisionDownloaded
		evaluation.DecisionReason = reasonPrefix + "_download"
	}
}

func applyReleaseDateRange(evaluation *ReleaseEvaluation, policy ReleasePolicyConfig, now time.Time, scene *stashboxgraphql.SceneFragment) {
	if evaluation.Decision != ReleaseDecisionDownloaded {
		return
	}
	if config.NormalizeSubscriptionReleaseDateRange(policy.ReleaseDateRange) == config.SubscriptionReleaseDateRangeAll {
		return
	}
	releaseDate, ok := parseReleaseDate(stringValue(scene.Date))
	if !ok {
		evaluation.Decision = ReleaseDecisionQueued
		evaluation.DecisionReason = "release_date_unknown_review"
		return
	}
	if releaseDate.Before(releaseDateCutoff(now, policy.ReleaseDateRange)) {
		evaluation.Decision = ReleaseDecisionQueued
		evaluation.DecisionReason = "release_date_out_of_range_review"
		if !policy.ReviewOutOfRange {
			evaluation.Decision = ReleaseDecisionBlocked
			evaluation.DecisionReason = "release_date_out_of_range_block"
		}
	}
}

func releasePerformerNames(targetPerformer *stashboxgraphql.PerformerFragment, scene *stashboxgraphql.SceneFragment) ([]string, bool) {
	if scene == nil {
		return nil, false
	}
	targetID := ""
	if targetPerformer != nil {
		targetID = strings.TrimSpace(targetPerformer.ID)
	}

	names := make([]string, 0, len(scene.Performers))
	matchedTarget := targetID == ""
	for _, appearance := range scene.Performers {
		if appearance == nil || appearance.Performer == nil {
			continue
		}
		name := strings.TrimSpace(appearance.Performer.Name)
		if name != "" {
			names = append(names, name)
		}
		if targetID != "" && strings.TrimSpace(appearance.Performer.ID) == targetID {
			matchedTarget = true
		}
	}
	return names, matchedTarget
}

func classifyRelease(scene *stashboxgraphql.SceneFragment, performerNames []string, maxGroupPerformerCount int) ReleaseClassification {
	count := len(performerNames)
	if isCompilationLikeScene(scene, count) {
		return ReleaseClassificationCompilationLike
	}
	switch {
	case count == 0:
		return ReleaseClassificationUnknown
	case count == 1:
		return ReleaseClassificationSolo
	case count <= config.NormalizeSubscriptionReleaseMaxGroupPerformerCount(maxGroupPerformerCount):
		return ReleaseClassificationSmallGroup
	default:
		return ReleaseClassificationLargeGroup
	}
}

func isCompilationLikeScene(scene *stashboxgraphql.SceneFragment, performerCount int) bool {
	if scene == nil {
		return false
	}
	if performerCount >= compilationLikePerformerThreshold {
		return true
	}
	fields := []string{
		normalizeForKeywordMatch(stringValue(scene.Title)),
		normalizeForKeywordMatch(stringValue(scene.Details)),
	}
	for _, tag := range scene.Tags {
		if tag == nil {
			continue
		}
		fields = append(fields, normalizeForKeywordMatch(tag.Name))
	}
	for _, field := range fields {
		for _, keyword := range compilationLikeKeywords {
			if strings.Contains(field, normalizeForKeywordMatch(keyword)) {
				return true
			}
		}
	}
	return false
}

func normalizeForKeywordMatch(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}

func parseReleaseDate(value string) (time.Time, bool) {
	value = strings.TrimSpace(value)
	if value == "" {
		return time.Time{}, false
	}
	layouts := []string{
		"2006-01-02",
		time.RFC3339,
		time.RFC3339Nano,
	}
	for _, layout := range layouts {
		parsed, err := time.Parse(layout, value)
		if err == nil {
			return parsed.UTC(), true
		}
	}
	return time.Time{}, false
}

func releaseDateCutoff(now time.Time, dateRange config.SubscriptionReleaseDateRange) time.Time {
	now = now.UTC()
	switch config.NormalizeSubscriptionReleaseDateRange(dateRange) {
	case config.SubscriptionReleaseDateRangeOneYear:
		return now.AddDate(-1, 0, 0)
	case config.SubscriptionReleaseDateRangeTwoYears:
		return now.AddDate(-2, 0, 0)
	case config.SubscriptionReleaseDateRangeThreeYears:
		return now.AddDate(-3, 0, 0)
	case config.SubscriptionReleaseDateRangeFiveYears:
		return now.AddDate(-5, 0, 0)
	default:
		return time.Time{}
	}
}
