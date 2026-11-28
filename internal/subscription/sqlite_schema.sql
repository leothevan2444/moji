CREATE TABLE IF NOT EXISTS subscription_performer_state (
  performer_id TEXT PRIMARY KEY,
  last_checked_at TEXT,
  last_error TEXT,
  activity_json TEXT NOT NULL DEFAULT '{}',
  next_check_at TEXT,
  check_failures INTEGER NOT NULL DEFAULT 0 CHECK(check_failures >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS idx_subscription_state_last_checked_at ON subscription_performer_state(last_checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_state_updated_at ON subscription_performer_state(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_state_next_check ON subscription_performer_state(next_check_at,performer_id) WHERE next_check_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS subscription_release_entities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  release_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'discovered' CHECK (status IN ('discovered', 'pending', 'processed', 'failed')),
  source TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  release_date TEXT,
  url TEXT,
  task_id TEXT,
  performer_count INTEGER NOT NULL DEFAULT 0,
  performer_names TEXT NOT NULL DEFAULT '[]',
  classification TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL DEFAULT '',
  decision_reason TEXT NOT NULL DEFAULT '',
  seen_at TEXT NOT NULL,
  processing_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(processing_json)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_release_entities_key
  ON subscription_release_entities (release_key);

CREATE INDEX IF NOT EXISTS idx_subscription_release_entities_date
  ON subscription_release_entities (release_date DESC, seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscription_release_entities_code
  ON subscription_release_entities (code);

CREATE INDEX IF NOT EXISTS idx_subscription_release_entities_status_seen_at
  ON subscription_release_entities (status, seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscription_release_entities_task_id
  ON subscription_release_entities (task_id);

CREATE TABLE IF NOT EXISTS subscription_performer_releases (
  performer_id TEXT NOT NULL,
  release_id INTEGER NOT NULL,
  linked_at TEXT NOT NULL,
  PRIMARY KEY (performer_id, release_id),
  FOREIGN KEY (performer_id) REFERENCES subscription_performer_state(performer_id) ON DELETE CASCADE,
  FOREIGN KEY (release_id) REFERENCES subscription_release_entities(id) ON DELETE CASCADE
) STRICT;

CREATE INDEX IF NOT EXISTS idx_subscription_performer_releases_performer_linked_at
  ON subscription_performer_releases (performer_id, linked_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscription_performer_releases_release_id
  ON subscription_performer_releases (release_id);

-- Durable decisions outlive performer snapshots, unsubscribe and display windows.
CREATE TABLE IF NOT EXISTS subscription_release_reviews (
 release_key TEXT PRIMARY KEY,
 source_endpoint TEXT NOT NULL,
 source_scene_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('PENDING','APPROVED','REJECTED','RESOLVED')),
 reason TEXT NOT NULL,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 error_code TEXT NOT NULL DEFAULT '',
 error_message TEXT NOT NULL DEFAULT '',
 UNIQUE(source_endpoint,source_scene_id)
) STRICT;
CREATE INDEX IF NOT EXISTS release_review_status_created ON subscription_release_reviews(status,created_at DESC,release_key);
CREATE TABLE IF NOT EXISTS subscription_review_performers (
 release_key TEXT NOT NULL REFERENCES subscription_release_reviews(release_key) ON DELETE CASCADE,
 performer_id TEXT NOT NULL,name TEXT NOT NULL DEFAULT '',position INTEGER NOT NULL,
 PRIMARY KEY(release_key,performer_id)
) STRICT;
CREATE INDEX IF NOT EXISTS review_performer_release ON subscription_review_performers(performer_id,release_key);

CREATE TABLE IF NOT EXISTS subscription_check_runs (
 id TEXT PRIMARY KEY,
 trigger TEXT NOT NULL,
 status TEXT NOT NULL,
 started_at TEXT NOT NULL,
 payload TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS idx_subscription_check_runs_started ON subscription_check_runs(started_at DESC);

CREATE TABLE IF NOT EXISTS subscription_upcoming_releases (
 release_key TEXT PRIMARY KEY,
 release_date TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('WAITING','UNCONFIRMED','HANDOFF_PENDING','HANDED_OFF')),
 next_check_at TEXT NOT NULL,
 code TEXT NOT NULL,
 title TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 record_json TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS upcoming_due ON subscription_upcoming_releases(state,next_check_at,release_key);
CREATE INDEX IF NOT EXISTS upcoming_calendar ON subscription_upcoming_releases(release_date,release_key);
CREATE TABLE IF NOT EXISTS subscription_upcoming_performers (
 release_key TEXT NOT NULL REFERENCES subscription_upcoming_releases(release_key) ON DELETE CASCADE,
 performer_id TEXT NOT NULL,
 name TEXT NOT NULL,
 PRIMARY KEY(release_key,performer_id)
) STRICT;
CREATE INDEX IF NOT EXISTS upcoming_performer ON subscription_upcoming_performers(performer_id,release_key);
