ALTER TABLE task_observations ADD COLUMN download_progress_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE task_observations ADD COLUMN stall_accumulated_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE task_observations ADD COLUMN stall_segment_started_at TEXT;
ALTER TABLE task_observations ADD COLUMN stall_last_observed_at TEXT;
