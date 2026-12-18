ALTER TABLE task_observations ADD COLUMN dead_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE task_observations ADD COLUMN dead_env_score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE task_observations ADD COLUMN dead_is_metadata INTEGER NOT NULL DEFAULT 0;
ALTER TABLE task_observations ADD COLUMN dead_reasons TEXT NOT NULL DEFAULT '';
