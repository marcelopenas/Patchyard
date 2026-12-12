-- 002_feed.sql
-- Feed, repository health and recognition fields used from M2 onward.

ALTER TABLE users ADD COLUMN tier INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN verified_contributions INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN merged_prs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN top_languages TEXT;
ALTER TABLE users ADD COLUMN profile_public INTEGER NOT NULL DEFAULT 0;

ALTER TABLE repos ADD COLUMN html_url TEXT;
ALTER TABLE repos ADD COLUMN default_branch TEXT NOT NULL DEFAULT 'main';
ALTER TABLE repos ADD COLUMN topics TEXT;
ALTER TABLE repos ADD COLUMN pushed_at TEXT;
ALTER TABLE repos ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
ALTER TABLE repos ADD COLUMN external_prs INTEGER;
ALTER TABLE repos ADD COLUMN engagement TEXT;
ALTER TABLE repos ADD COLUMN min_contributor_tier INTEGER NOT NULL DEFAULT 0;
ALTER TABLE repos ADD COLUMN verified INTEGER NOT NULL DEFAULT 0;

ALTER TABLE items ADD COLUMN title TEXT;
ALTER TABLE items ADD COLUMN url TEXT;
ALTER TABLE items ADD COLUMN number INTEGER;
ALTER TABLE items ADD COLUMN author TEXT;
ALTER TABLE items ADD COLUMN comments INTEGER NOT NULL DEFAULT 0;
ALTER TABLE items ADD COLUMN created_at TEXT;
ALTER TABLE items ADD COLUMN closed_at TEXT;
ALTER TABLE items ADD COLUMN severity TEXT;
ALTER TABLE items ADD COLUMN detail TEXT;

CREATE UNIQUE INDEX idx_repos_owner_name ON repos(owner, name);
CREATE INDEX idx_repos_language ON repos(language);
CREATE INDEX idx_repos_pushed ON repos(pushed_at);
CREATE INDEX idx_repos_stars ON repos(stars);
CREATE INDEX idx_items_state_first_seen ON items(state, first_seen_at);
CREATE INDEX idx_items_tier ON items(tier);
CREATE INDEX idx_items_ghsa ON items(ghsa_id);

CREATE TABLE advisories (
  id TEXT PRIMARY KEY,
  ghsa_id TEXT NOT NULL UNIQUE,
  cve_id TEXT,
  summary TEXT NOT NULL,
  severity TEXT NOT NULL,
  html_url TEXT NOT NULL,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  repo_id TEXT REFERENCES repos(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'github'
);

CREATE INDEX idx_advisories_published ON advisories(published_at);
CREATE INDEX idx_advisories_repo ON advisories(repo_id);

CREATE TABLE claims (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'interested',
  pr_url TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_claims_user_item ON claims(user_id, item_id);
CREATE INDEX idx_claims_user_status ON claims(user_id, status);
CREATE INDEX idx_claims_expiry ON claims(expires_at);

CREATE UNIQUE INDEX idx_leads_user_item ON leads(user_id, security_item_id);
CREATE UNIQUE INDEX idx_watchlist_items_unique ON watchlist_items(watchlist_id, repo_id, preset_id);
CREATE UNIQUE INDEX idx_notification_prefs_user ON notification_prefs(user_id);
CREATE UNIQUE INDEX idx_push_sub_user_endpoint ON push_subscriptions(user_id, endpoint);
