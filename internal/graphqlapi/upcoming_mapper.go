package graphqlapi

import (
	"context"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/subscription"
	"time"
)

type upcomingService interface {
	ListUpcomingReleases(context.Context, subscription.UpcomingQuery) (subscription.UpcomingPage, error)
	RefreshUpcomingRelease(context.Context, string) (*subscription.UpcomingRelease, error)
}

func performerLinksToModel(links []subscription.PerformerLink) []*model.PerformerLink {
	out := make([]*model.PerformerLink, 0, len(links))
	for _, link := range links {
		out = append(out, &model.PerformerLink{
			Name:             link.Name,
			StashPerformerID: nilIfEmpty(link.StashPerformerID),
		})
	}
	return out
}

func upcomingToModel(r subscription.UpcomingRelease) *model.UpcomingRelease {
	out := &model.UpcomingRelease{
		Key:               r.Release.Key,
		Code:              r.Release.Code,
		Title:             r.Release.Title,
		Date:              r.Release.Date,
		ImageURL:          r.Release.ImageURL,
		SourceURL:         r.Release.URL,
		State:             r.State,
		Decision:          string(r.Release.Decision),
		ErrorCode:         r.LastErrorCode,
		MetadataCheckedAt: r.MetadataCheckedAt.Format(time.RFC3339),
		PerformerNames:    nonNilStrings(r.Release.PerformerNames),
		Performers:        []*model.UpcomingPerformer{},
		PerformerLinks:    performerLinksToModel(r.PerformerLinks),
	}
	for _, a := range r.Performers {
		out.Performers = append(out.Performers, &model.UpcomingPerformer{ID: a.ID, Name: a.Name})
	}
	return out
}
