CREATE TABLE selection_report_candidates (
 diagnostic_id INTEGER NOT NULL REFERENCES diagnostics(id) ON DELETE CASCADE,
 candidate_id TEXT NOT NULL,
 ref_json TEXT NOT NULL CHECK(json_valid(ref_json)),
 PRIMARY KEY(diagnostic_id, candidate_id)
) STRICT;
