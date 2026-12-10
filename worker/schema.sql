CREATE TABLE IF NOT EXISTS votes (
  voter_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (voter_id, post_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS votes_by_post ON votes(post_id);
