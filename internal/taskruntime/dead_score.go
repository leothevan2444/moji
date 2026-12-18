package taskruntime

import (
	"math"
	"slices"
	"strings"
	"time"

	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

const (
	DeadReasonStalled           = "STALLED"
	DeadReasonMetaStalled       = "META_STALLED"
	DeadReasonNoSeeds           = "NO_SEEDS"
	DeadReasonSeedsUnreachable  = "SEEDS_UNREACHABLE"
	DeadReasonNoCompleteCopy    = "NO_COMPLETE_COPY"
	DeadReasonNeverSeenComplete = "NEVER_SEEN_COMPLETE"
	DeadReasonStaleComplete     = "STALE_COMPLETE"
)

type deadEnvSnapshot struct {
	envScore   int
	isMetadata bool
	reasons    []string
	hasEnv     bool
}

func (e deadEnvSnapshot) equal(other deadEnvSnapshot) bool {
	return e.envScore == other.envScore &&
		e.isMetadata == other.isMetadata &&
		e.hasEnv == other.hasEnv &&
		slices.Equal(e.reasons, other.reasons)
}

func evaluateDeadEnv(torrent qbittorrent.Torrent, now time.Time) deadEnvSnapshot {
	reasons := make([]string, 0, 4)

	var seedsScore int
	switch {
	case torrent.NumSeeds <= 0 && torrent.NumComplete == 0:
		seedsScore = 25
		reasons = append(reasons, DeadReasonNoSeeds)
	case torrent.NumSeeds <= 0 && torrent.NumComplete < 0:
		seedsScore = 20
		reasons = append(reasons, DeadReasonNoSeeds)
	case torrent.NumSeeds <= 0 && torrent.NumComplete > 0:
		seedsScore = 12
		reasons = append(reasons, DeadReasonSeedsUnreachable)
	default:
		seedsScore = 3
	}

	var availScore int
	isMetadata := torrent.State == qbittorrent.TorrentStateMetaDL || torrent.State == qbittorrent.TorrentStateForcedMetaDL
	switch {
	case isMetadata:
		availScore = 20
		reasons = append(reasons, DeadReasonMetaStalled)
	case torrent.Availability >= 0 && torrent.Availability < 1.0:
		if torrent.Availability <= torrent.Progress+0.001 {
			availScore = 20
		} else {
			availScore = 16
		}
		reasons = append(reasons, DeadReasonNoCompleteCopy)
	case torrent.Availability < 0:
		availScore = 5
	default:
		availScore = 0
	}

	var historyScore int
	if torrent.SeenComplete <= 0 {
		historyScore = 10
		reasons = append(reasons, DeadReasonNeverSeenComplete)
	} else {
		seenAt := time.Unix(torrent.SeenComplete, 0).UTC()
		age := now.UTC().Sub(seenAt)
		switch {
		case age >= 48*time.Hour:
			historyScore = 7
			reasons = append(reasons, DeadReasonStaleComplete)
		case age >= 24*time.Hour:
			historyScore = 3
		default:
			historyScore = 0
		}
	}

	return deadEnvSnapshot{
		envScore:   seedsScore + availScore + historyScore,
		isMetadata: isMetadata,
		reasons:    reasons,
		hasEnv:     true,
	}
}

func computeDeadScore(stallSeconds int64, env deadEnvSnapshot) (int, []string) {
	if stallSeconds < 60 {
		return 0, nil
	}
	stallHours := float64(stallSeconds) / 3600.0
	tau := 24.0
	ramp := 2.0
	if env.isMetadata {
		tau = 6.0
		ramp = 0.5
	}
	sTime := 45.0 * (1.0 - math.Exp(-stallHours/tau))
	gate := math.Min(1.0, stallHours/ramp)
	score := clampDeadScore(int(math.Round(sTime + gate*float64(max(0, env.envScore)))))
	if score <= 0 {
		return 0, nil
	}

	reasons := make([]string, 0, len(env.reasons)+1)
	if !env.isMetadata && (stallSeconds >= 3600 || score >= 30) {
		reasons = append(reasons, DeadReasonStalled)
	}
	for _, reason := range env.reasons {
		if reason != "" && !slices.Contains(reasons, reason) {
			reasons = append(reasons, reason)
		}
	}
	return score, reasons
}

func clampDeadScore(score int) int {
	if score < 0 {
		return 0
	}
	if score > 100 {
		return 100
	}
	return score
}

func encodeDeadReasons(reasons []string) string {
	if len(reasons) == 0 {
		return ""
	}
	clean := make([]string, 0, len(reasons))
	for _, r := range reasons {
		r = strings.TrimSpace(r)
		if r != "" && !slices.Contains(clean, r) {
			clean = append(clean, r)
		}
	}
	return strings.Join(clean, ",")
}

func decodeDeadReasons(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" && !slices.Contains(out, part) {
			out = append(out, part)
		}
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func deadEnvFromObservation(obs storage.TaskObservation) deadEnvSnapshot {
	reasons := decodeDeadReasons(obs.DeadReasons)
	envReasons := make([]string, 0, len(reasons))
	for _, r := range reasons {
		if r == DeadReasonStalled {
			continue
		}
		envReasons = append(envReasons, r)
	}
	hasEnv := obs.DeadEnvScore > 0 || obs.DeadIsMetadata || len(envReasons) > 0
	return deadEnvSnapshot{
		envScore:   max(0, obs.DeadEnvScore),
		isMetadata: obs.DeadIsMetadata,
		reasons:    envReasons,
		hasEnv:     hasEnv,
	}
}
