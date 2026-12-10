package config

// EditAccessKeys atomically edits only the latest key list. Account/origin edits
// and concurrent key creations cannot overwrite each other's settings.
func (s *Store) EditAccessKeys(edit func([]APIKeyConfig) ([]APIKeyConfig, error)) (*Config, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	keys := append([]APIKeyConfig{}, s.cfg.System.Access.APIKeys...)
	keys, err := edit(keys)
	if err != nil {
		return nil, err
	}
	if keys == nil {
		keys = []APIKeyConfig{}
	}
	return s.applyPatchLocked(map[string]any{"system": map[string]any{"access": map[string]any{"api_keys": keys}}})
}
