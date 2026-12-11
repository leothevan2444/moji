package graphqlapi

import (
	"context"
	"github.com/leothevan2444/moji/internal/access"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
)

func accessKeyModel(key access.APIKey) *model.AccessAPIKey {
	return &model.AccessAPIKey{ID: key.ID, Name: key.Name, MaskedKey: key.MaskedKey, CreatedAt: formatOptionalTime(key.CreatedAt), LastUsedAt: formatOptionalTime(key.LastUsedAt)}
}
func (r *Resolver) accessSettings(ctx context.Context) (*model.AccessSettings, error) {
	out := &model.AccessSettings{APIKeys: []*model.AccessAPIKey{}, AllowedOrigins: []string{}}
	if r.Access == nil {
		return out, nil
	}
	cfg := r.Access.Settings()
	out.AuthenticationEnabled = cfg.Enabled()
	out.Username = cfg.Username
	out.AllowedOrigins = append(out.AllowedOrigins, cfg.AllowedOrigins...)
	keys, err := r.Access.Keys(ctx)
	if err != nil {
		return nil, err
	}
	for _, key := range keys {
		out.APIKeys = append(out.APIKeys, accessKeyModel(key))
	}
	return out, nil
}
