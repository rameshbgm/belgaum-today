-- Apply after 2026-09-publish-admin-rss-feeds.sql and before deploying AI discovery.
ALTER TABLE articles MODIFY category ENUM('india','world','business','technology','entertainment','sports','belgaum','travel','science','health','lifestyle','food','education','environment','culture','finance','ai') NOT NULL,
    ADD COLUMN discovery_method ENUM('openai_web') NULL DEFAULT NULL;
ALTER TABLE rss_feed_config MODIFY category ENUM('india','world','business','technology','entertainment','sports','belgaum','travel','science','health','lifestyle','food','education','environment','culture','finance','ai') NOT NULL;
ALTER TABLE rss_fetch_logs MODIFY category ENUM('india','world','business','technology','entertainment','sports','belgaum','travel','science','health','lifestyle','food','education','environment','culture','finance','ai') NOT NULL;
ALTER TABLE trending_articles MODIFY category ENUM('india','world','business','technology','entertainment','sports','belgaum','travel','science','health','lifestyle','food','education','environment','culture','finance','ai') NOT NULL;

INSERT INTO categories (name, slug, description, color)
VALUES ('AI', 'ai', 'AI research, releases, business and policy from around the world', '#2338B7')
ON DUPLICATE KEY UPDATE slug = 'ai';

CREATE OR REPLACE VIEW public_articles AS
SELECT a.* FROM articles a
LEFT JOIN rss_feed_config f ON f.id = a.feed_id
WHERE a.status = 'published'
  AND (
    (f.publisher_domain IS NOT NULL AND f.publisher_domain = a.publisher_domain)
    OR (a.discovery_method = 'openai_web' AND a.publisher_domain IS NOT NULL)
  );
