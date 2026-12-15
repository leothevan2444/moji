CREATE TABLE stash_library_samples (
 sampled_on TEXT PRIMARY KEY CHECK(sampled_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
 scene_count INTEGER NOT NULL CHECK(scene_count>=0),
 scenes_bytes INTEGER NOT NULL CHECK(scenes_bytes>=0),
 scenes_duration_seconds REAL NOT NULL CHECK(scenes_duration_seconds>=0),
 performer_count INTEGER NOT NULL CHECK(performer_count>=0),
 sampled_at TEXT NOT NULL
) STRICT;
