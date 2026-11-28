-- Apply after 2026-11-ai-news-category.sql.
-- Keep manually entered, publisher-attributed AI stories visible through the
-- same public article view as OpenAI-discovered stories.
ALTER TABLE articles
    MODIFY COLUMN discovery_method ENUM('openai_web', 'manual_editor') NULL DEFAULT NULL;

CREATE OR REPLACE VIEW public_articles AS
SELECT a.* FROM articles a
LEFT JOIN rss_feed_config f ON f.id = a.feed_id
WHERE a.status = 'published'
  AND (
    (f.publisher_domain IS NOT NULL AND f.publisher_domain = a.publisher_domain)
    OR (a.discovery_method IN ('openai_web', 'manual_editor') AND a.publisher_domain IS NOT NULL)
  );
