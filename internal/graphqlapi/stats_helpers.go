package graphqlapi

import (
	"time"

	"github.com/leothevan2444/moji/internal/apptime"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

func validateStatsDays(days int) error {
	switch days {
	case 7, 30, 90:
		return nil
	default:
		return errStatsRangeInvalid
	}
}

func (r *Resolver) statsRange(days int) (start, end time.Time, tz string, loc *time.Location, err error) {
	if err := validateStatsDays(days); err != nil {
		return time.Time{}, time.Time{}, "", nil, err
	}
	rawTZ := ""
	if r.Timezone != nil {
		rawTZ = r.Timezone()
	}
	tz = apptime.EffectiveTimezone(rawTZ)
	loc = apptime.Location(tz)
	now := time.Now().In(loc)
	y, m, d := now.Date()
	start = time.Date(y, m, d-(days-1), 0, 0, 0, 0, loc)
	return start, now, tz, loc, nil
}

func durationStatToModel(stat *taskruntime.DurationStat) *model.DurationStat {
	if stat == nil {
		return nil
	}
	return &model.DurationStat{
		SampleCount:   stat.SampleCount,
		MedianSeconds: stat.MedianSeconds,
		P90Seconds:    stat.P90Seconds,
	}
}
