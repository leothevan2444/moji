package indexeradmin

import (
	"context"
	"time"

	"github.com/leothevan2444/moji/internal/indexer"
)

// Summary contains local statistics only. Reading Home never refreshes a remote
// directory or starts a site request; site errors belong to management/history.
type Summary struct {
	Revision            string
	Total               int
	Hours               int
	Statistics          *indexer.ExecutionStatistics
	StatisticsErrorCode string
}

type ReviewSite struct {
	InstanceID       string
	Name             string
	Searches         int
	SuccessRate      *float64
	AverageElapsedMs *float64
}

type ReviewSummary struct {
	WindowStartedAt     time.Time
	WindowEndedAt       time.Time
	StatisticsErrorCode string
	Sites               []ReviewSite
}

type siteStatisticsReader interface {
	SiteStatistics(context.Context, time.Time, int) (map[string]indexer.SiteExecutionStatistics, time.Time, time.Time, error)
}

func (s *Service) Summary(ctx context.Context, hours int) (Summary, error) {
	if hours != 24 && hours != 72 && hours != 336 {
		return Summary{}, indexer.ErrInvalidQuery
	}
	page, err := s.Instances(ctx)
	if err != nil {
		return Summary{}, err
	}
	result := summarize(page)
	result.Hours = hours
	if s.statistics != nil {
		stats, err := s.statistics.Statistics(ctx, time.Now().UTC(), hours)
		if err != nil {
			if ctx.Err() != nil {
				return Summary{}, ctx.Err()
			}
			result.StatisticsErrorCode = indexer.ErrStateUnavailable.Error()
		} else {
			result.Statistics = &stats
		}
	}
	return result, nil
}
func summarize(page InstancePage) Summary {
	count := 0
	for _, site := range page.Items {
		if site.Enabled {
			count++
		}
	}
	return Summary{Revision: page.Revision, Total: count}
}

func (s *Service) Review(ctx context.Context, days int) (ReviewSummary, error) {
	windowDays := min(days, 14)
	if windowDays <= 0 {
		return ReviewSummary{}, indexer.ErrInvalidQuery
	}
	hours := windowDays * 24
	now := time.Now().UTC()
	out := ReviewSummary{
		WindowStartedAt: now.Add(-time.Duration(hours) * time.Hour),
		WindowEndedAt:   now,
		Sites:           []ReviewSite{},
	}
	page, err := s.Instances(ctx)
	if err != nil {
		return ReviewSummary{}, err
	}
	var statsBySite map[string]indexer.SiteExecutionStatistics
	if reader, ok := s.statistics.(siteStatisticsReader); ok && reader != nil {
		loaded, started, ended, err := reader.SiteStatistics(ctx, now, hours)
		if err != nil {
			if ctx.Err() != nil {
				return ReviewSummary{}, ctx.Err()
			}
			out.StatisticsErrorCode = indexer.ErrStateUnavailable.Error()
		} else {
			out.WindowStartedAt = started
			out.WindowEndedAt = ended
			statsBySite = loaded
		}
	}
	for _, site := range page.Items {
		item := ReviewSite{
			InstanceID: site.ID,
			Name:       site.Name,
		}
		if st, ok := statsBySite[site.ID]; ok && st.Searches > 0 {
			item.Searches = st.Searches
			rate := 100 * float64(st.Succeeded) / float64(st.Searches)
			item.SuccessRate = &rate
			if st.TimedSearches > 0 && st.TotalElapsedMs > 0 {
				elapsed := float64(st.TotalElapsedMs) / float64(st.TimedSearches)
				item.AverageElapsedMs = &elapsed
			}
		}
		out.Sites = append(out.Sites, item)
	}
	return out, nil
}
