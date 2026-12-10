package stash

import (
	"context"
	"fmt"
	"reflect"
	"strings"

	"github.com/leothevan2444/moji/pkg/stash/graphql"
)

// PerformerSubscriptionFlagsByIDs makes one bounded request for membership only.
func (c *Client) PerformerSubscriptionFlagsByIDs(ctx context.Context, ids []string) (map[string]map[string]any, error) {
	out := make(map[string]map[string]any, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	if len(ids) > 100 {
		return nil, fmt.Errorf("membership query supports at most 100 IDs")
	}
	// Stash FindMany rejects the entire batch when any ID was deleted. Nullable
	// findPerformer aliases retain missing identities in one HTTP request. Only
	// fixed alias/variable names are composed; IDs are always GraphQL variables.
	declarations := make([]string, len(ids))
	fields := make([]string, len(ids))
	type membershipActor struct {
		ID           string         `json:"id" graphql:"id"`
		CustomFields map[string]any `json:"custom_fields" graphql:"custom_fields"`
	}
	actorType := reflect.TypeOf((*membershipActor)(nil))
	responseFields := make([]reflect.StructField, len(ids))
	variables := map[string]any{}
	for i, id := range ids {
		name := fmt.Sprintf("id%d", i)
		declarations[i] = "$" + name + ":ID!"
		fields[i] = fmt.Sprintf("p%d:findPerformer(id:$%s){id custom_fields}", i, name)
		variables[name] = id
		responseFields[i] = reflect.StructField{Name: fmt.Sprintf("P%d", i), Type: actorType, Tag: reflect.StructTag(fmt.Sprintf(`json:"p%d" graphql:"p%d"`, i, i))}
	}
	query := "query PerformerSubscriptionFlagsByIDs(" + strings.Join(declarations, ",") + "){" + strings.Join(fields, " ") + "}"
	// gqlgenc's decoder requires struct fields for root aliases. The shape is
	// bounded by the input limit and contains exactly the requested aliases.
	result := reflect.New(reflect.StructOf(responseFields))
	if err := c.resolve().Client.Post(ctx, "PerformerSubscriptionFlagsByIDs", query, result.Interface(), variables); err != nil {
		return nil, err
	}
	for i := range ids {
		actor := result.Elem().Field(i)
		if !actor.IsNil() {
			value := actor.Interface().(*membershipActor)
			out[value.ID] = value.CustomFields
		}
	}
	return out, nil
}

// PerformerSubscriptionFlags reads membership without actor metadata or scenes.
func (c *Client) PerformerSubscriptionFlags(ctx context.Context) ([]*graphql.PerformerSubscriptionFlags_AllPerformers, error) {
	result, err := c.graphql.PerformerSubscriptionFlags(ctx)
	if err != nil {
		return nil, err
	}
	return result.AllPerformers, nil
}

func (c *Client) FindPerformerByID(ctx context.Context, id string) (*graphql.PerformerFragment, error) {
	performer, err := c.graphql.FindPerformerByID(context.Background(), id)
	if err != nil {
		return nil, err
	}
	return performer.FindPerformer, nil
}

func (c *Client) FindPerformers(ctx context.Context, performerFilter *graphql.PerformerFilterType,
	filter *graphql.FindFilterType, performerIds []int, ids []string) ([]*graphql.PerformerFragment, error) {
	performers, err := c.graphql.FindPerformers(context.Background(), performerFilter, filter, performerIds, ids)
	if err != nil {
		return nil, err
	}
	return performers.FindPerformers.Performers, nil
}

func (c *Client) AllPerformers(ctx context.Context) ([]*graphql.PerformerFragment, error) {
	performers, err := c.graphql.AllPerformers(context.Background())
	if err != nil {
		return nil, err
	}
	return performers.AllPerformers, nil
}

// PerformerList reads only the fields used by the actor list and its filters.
func (c *Client) PerformerList(ctx context.Context) ([]*graphql.PerformerListFragment, error) {
	result, err := c.resolve().PerformerList(ctx)
	if err != nil {
		return nil, err
	}
	return result.AllPerformers, nil
}
