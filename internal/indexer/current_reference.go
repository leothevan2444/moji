package indexer

import "context"

// FetchCurrentReference admits a new user operation against the current source.
// FetchReference/FetchRecord retain snapshots for work already in progress.
func (s *Service) FetchCurrentReference(ctx context.Context, id string) (Artifact, error) {
	lease, err := s.ResolveReference(ctx, id)
	if err != nil {
		return Artifact{}, err
	}
	defer lease.Release()
	return s.FetchRecord(ctx, lease.Record)
}

func (s *Service) validateCurrentResource(ctx context.Context, record ResourceRecord) error {
	current, err := s.currentInstance(ctx, record.Ref.InstanceID)
	if err != nil {
		return err
	}
	return s.checkReference(ctx, current, record)
}

func (s *Service) currentInstance(ctx context.Context, id string) (InstanceSnapshot, error) {
	var current InstanceSnapshot
	if provider, ok := s.provider.(interface {
		ReferenceSnapshot(context.Context, string) (InstanceSnapshot, error)
	}); ok {
		var err error
		current, err = provider.ReferenceSnapshot(ctx, id)
		if err != nil {
			return current, err
		}
	} else {
		var registry Registry
		var err error
		if provider, ok := s.provider.(interface {
			CachedSnapshot(context.Context) (Registry, error)
		}); ok {
			registry, err = provider.CachedSnapshot(ctx)
		} else {
			registry, err = s.provider.Snapshot(ctx)
		}
		if err != nil {
			return current, err
		}
		instances, err := orderedInstances(registry, []string{id})
		if err != nil || len(instances) != 1 {
			return current, ErrReference
		}
		current = instances[0]
	}

	return current, nil
}

// FetchReportResource reconstructs only the current instance. The report
// retains no account snapshot and never relies on a live search lease.
func (s *Service) FetchReportResource(ctx context.Context, ref ResourceRef) (Artifact, string, error) {
	current, err := s.currentInstance(ctx, ref.InstanceID)
	if err != nil {
		return Artifact{}, "", err
	}
	if ref.Kind == Builtin {
		if s.bundles == nil {
			return Artifact{}, "", ErrNotConfigured
		}
		lease, err := s.bundles.Acquire(ctx, "")
		if err != nil {
			return Artifact{}, "", err
		}
		defer lease.Release()
		plan := lease.Bundle.Plans[current.DefinitionID]
		if plan == nil || plan.Digest != ref.DefinitionDigest {
			return Artifact{}, "", ErrReference
		}
		current.BundleRevision = lease.Bundle.Manifest.Revision
		ref.BundleRevision = current.BundleRevision
	}
	record := ResourceRecord{Version: 1, Instance: current, Ref: ref}
	if err = record.Validate(); err != nil {
		return Artifact{}, "", err
	}
	if !current.Enabled {
		return Artifact{}, "", ErrReference
	}
	if ref.Locator.MagnetURI != "" {
		return Artifact{Magnet: ref.Locator.MagnetURI}, current.Name, nil
	}
	artifact, err := s.FetchRecord(ctx, record)
	return artifact, current.Name, err
}

func (s *Service) checkReference(ctx context.Context, current InstanceSnapshot, record ResourceRecord) error {
	if !current.Enabled || current.ID != record.Instance.ID || current.Kind != record.Instance.Kind || current.ConfigRevision != record.Ref.ConfigRevision || current.DefinitionID != record.Instance.DefinitionID || current.RemoteID != record.Instance.RemoteID {
		return ErrReference
	}
	if current.Kind == Builtin {
		if s.bundles == nil {
			return ErrNotConfigured
		}
		lease, err := s.bundles.Acquire(ctx, "")
		if err != nil {
			return err
		}
		defer lease.Release()
		plan := lease.Bundle.Plans[current.DefinitionID]
		if plan == nil || plan.Digest != record.Ref.DefinitionDigest {
			return ErrReference
		}
	}
	return ctx.Err()
}
