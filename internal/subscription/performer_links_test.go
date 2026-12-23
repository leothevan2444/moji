package subscription

import (
	"testing"

	stashgraphql "github.com/leothevan2444/moji/pkg/stash/graphql"
)

func TestMatchStashPerformerLinksResolvesUnsubscribedAndAliasPerformers(t *testing.T) {
	stashActors := []*stashgraphql.PerformerFragment{
		{ID: "p-sub", Name: "Subscribed Actor", AliasList: []string{"SA"}},
		{ID: "p-unsub", Name: "Library Co-Star", AliasList: []string{"Co-Star Alias"}},
	}
	recorded := []ReviewPerformer{{ID: "p-sub", Name: "Subscribed Actor"}}

	links := matchStashPerformerLinks(
		[]string{"Subscribed Actor", "Co-Star Alias", "Not In Stash"},
		recorded,
		stashActors,
	)

	if len(links) != 3 {
		t.Fatalf("expected 3 links, got %+v", links)
	}
	if links[0] != (PerformerLink{Name: "Subscribed Actor", StashPerformerID: "p-sub"}) {
		t.Fatalf("link[0] = %+v", links[0])
	}
	if links[1] != (PerformerLink{Name: "Co-Star Alias", StashPerformerID: "p-unsub"}) {
		t.Fatalf("link[1] = %+v", links[1])
	}
	if links[2] != (PerformerLink{Name: "Not In Stash", StashPerformerID: ""}) {
		t.Fatalf("link[2] = %+v", links[2])
	}
}

func TestMatchStashPerformerLinksFallsBackWhenStashUnavailable(t *testing.T) {
	recorded := []ReviewPerformer{{ID: "p-sub", Name: "Subscribed Actor"}}
	links := matchStashPerformerLinks([]string{"Subscribed Actor", "Other"}, recorded, nil)
	if len(links) != 2 || links[0].StashPerformerID != "p-sub" || links[1].StashPerformerID != "" {
		t.Fatalf("fallback links = %+v", links)
	}
}
