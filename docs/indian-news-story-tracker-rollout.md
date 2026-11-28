# Publisher feeds and Story Tracker rollout

The admin RSS feed list is the publication source for standard categories. Every active, valid feed is fetched. The publisher domain is retained for attribution and can differ from the host of the RSS XML. Inactive feeds stop fetching. Articles already published from them remain visible.

Production schema: `2026-09-source-attribution-and-digest.sql`, `2026-09-indian-sources-story-tracker.sql`, `2026-09-admin-added-feeds.sql`, `2026-09-story-tracker-ai-summaries.sql`, `2026-09-publish-admin-rss-feeds.sql`, `2026-09-rss-restore-audit.sql`, and `2026-09-ai-suggested-stories.sql` have been applied to the configured Hostinger database. The `geo_status` column is retained for older records but no longer controls publication.

To recover saved articles written before feed attribution, first run `node scripts/restore-legacy-news.mjs` for a dry run, then stage an audited batch with `node scripts/restore-legacy-news.mjs --apply --limit=1000`. The script prints a run ID; `node scripts/restore-legacy-news.mjs --rollback=<run-id>` restores the previous feed, domain, and status values if they have not changed since that run. Each stage is capped at 5,000 inspected rows. The script matches direct article URLs to configured publisher domains, assigns a feed, and publishes rows previously held solely by AI classification. It keeps manually archived articles archived. Run `--link-only` as a dry run, then with `--apply`, to connect exact RSS item URLs from the four latest completed fetches to their article IDs.

For a new database, apply the migrations in order, configure publisher RSS feeds in Admin → RSS Feeds, then run RSS fetching. Story Tracker uses GPT-6 Luna to group reports and create short, cited summaries; it does not decide article eligibility. If using external cron, call `POST /api/cron/story-tracker` with `Authorization: Bearer <CRON_SECRET>` after RSS fetching.

The trending analysis chooses one story per category from a successful GPT-6 Luna ranking, generates its source-linked summary, and saves it in `ai_suggested_stories`. AI News and the Story Tracker detail route show these completed selections only. A failed AI ranking does not create a recency-based suggestion. The configured Hostinger analysis on 2026-09-29 created one sourced pick in each of the six populated categories.

Verify the homepage, category pages, search, article pages, story timelines, RSS output, and daily digest with a current item from an admin feed. The item should appear as published with its direct publisher link, including when its subject is outside India. Google News and Reuters URLs should remain absent.

## AI news category

Apply `2026-11-ai-news-category.sql` before deploying this feature. It adds the AI category and lets published discoveries appear in the shared public article index.

In **Editorial desk → AI News**, use **Discover AI news** to search the public web using OpenAI and save drafts from cited publisher pages. Open a draft to verify or edit the publisher, headline, description, image and publication time, then publish it to the AI category. **Fetch AI feeds** imports any AI feeds added by an editor.

With a configured `OPENAI_API_KEY`, discovery runs daily at 00:01 in `AI_NEWS_TIME_ZONE` (default `Asia/Kolkata`) and searches only the previous local calendar day. OpenAI returns a detailed summary with citations; the importer checks the cited publisher page, exact publication date, and image before saving. Verified scheduled stories publish to the AI section. Manual discovery saves drafts. Runs, date windows, counts, saved URLs, and errors appear in **AI Agent Logs → AI news discovery**. Search results remain available in the article archive after publication.
