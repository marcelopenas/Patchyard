-- 004_feed_metrics.sql
-- Repository metadata, popularity and item complexity for the feed.

ALTER TABLE repos ADD COLUMN forks INTEGER;
ALTER TABLE repos ADD COLUMN watchers INTEGER;
ALTER TABLE repos ADD COLUMN contributors INTEGER;
ALTER TABLE repos ADD COLUMN size_kb INTEGER;
ALTER TABLE repos ADD COLUMN license TEXT;
ALTER TABLE repos ADD COLUMN popularity INTEGER;

ALTER TABLE items ADD COLUMN complexity INTEGER NOT NULL DEFAULT 1;

UPDATE items SET complexity = MIN(
  5,
  MAX(
    1,
    1 + COALESCE(tier, 0) + CASE
      WHEN COALESCE(comments, 0) >= 25 THEN 1
      WHEN COALESCE(comments, 0) >= 8 THEN 1
      ELSE 0
    END
  )
);

CREATE INDEX idx_repos_popularity ON repos(popularity);
CREATE INDEX idx_repos_license ON repos(license);
CREATE INDEX idx_items_complexity ON items(complexity);
