import { randomUUID } from 'node:crypto';
import { query, execute, insert } from '@/lib/db';
import { fetchAllFeeds, RssFeedConfig } from '@/lib/rss';
import { publisherUrl, assertSourcePolicyConfigured } from '@/lib/source-policy';
import { generateSlug, calculateReadingTime } from '@/lib/utils';
import { fileLogger } from '@/lib/fileLogger';
import { isBelgaumStory } from '@/lib/local-news';
import { isAiLab, isAiNews } from '@/lib/ai-news-topics';

type FetchItemLog = {
    title: string;
    url: string | null;
    pubDate: Date | null;
    action: 'new' | 'skipped' | 'error';
    skipReason?: string;
    errorMessage?: string;
    articleId?: number | null;
};

async function saveFetchItems(runId: string, feed: RssFeedConfig, items: FetchItemLog[]): Promise<void> {
    for (let offset = 0; offset < items.length; offset += 100) {
        const batch = items.slice(offset, offset + 100);
        const unresolved = batch.filter(item => !item.articleId && item.url)
            .map(item => ({ item, sourceUrl: publisherUrl(item.url!) }))
            .filter((entry): entry is { item: FetchItemLog; sourceUrl: string } => Boolean(entry.sourceUrl));
        const sourceUrls = [...new Set(unresolved.map(entry => entry.sourceUrl))];
        if (sourceUrls.length) {
            const existing = await query<Array<{ id: number; source_url: string }>>(
                `SELECT id, source_url FROM articles WHERE source_url IN (${sourceUrls.map(() => '?').join(', ')})`, sourceUrls
            );
            const articleIds = new Map(existing.map(article => [article.source_url, article.id]));
            for (const { item, sourceUrl } of unresolved) {
                item.url = sourceUrl;
                item.articleId = articleIds.get(sourceUrl) ?? null;
            }
        }
        const values = batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params = batch.flatMap(item => [
            runId, feed.id, feed.name.slice(0, 100), item.title.slice(0, 500), item.url?.slice(0, 1000) || null,
            item.pubDate && Number.isFinite(item.pubDate.getTime()) ? item.pubDate : null,
            item.action, item.skipReason?.slice(0, 200) || null, item.errorMessage || null, item.articleId ?? null,
        ]);
        await execute(
            `INSERT INTO rss_fetch_items
             (run_id, feed_id, feed_name, item_title, item_url, item_pub_date, action, skip_reason, error_message, article_id)
             VALUES ${values}`,
            params,
        );
    }
}

export async function runRssFetch(options: {
    feedIds?: number[];
    categories?: string[];
    triggerType?: 'manual' | 'cron' | 'scheduled';
    triggeredBy?: string;
} = {}): Promise<{ newArticles: number; skipped: number; errors: number; feedsProcessed: number }> {
    const start = Date.now();
    fileLogger.info('cron', '═══ Scheduled RSS fetch started ═══');

    assertSourcePolicyConfigured();
    const configuredFeeds = await query<RssFeedConfig[]>(`SELECT * FROM rss_feed_config WHERE is_active = true`);
    const feeds = configuredFeeds.filter(feed =>
        (!options.feedIds?.length || options.feedIds.includes(feed.id)) &&
        (!options.categories?.length || options.categories.includes(feed.category)));

    const runId = randomUUID();
    await insert(
        `INSERT INTO rss_fetch_runs (run_id, trigger_type, triggered_by, total_feeds, started_at)
         VALUES (?, ?, ?, ?, ?)`,
        [runId, options.triggerType || 'manual', options.triggeredBy || null, feeds.length, new Date(start)]
    );

    if (feeds.length === 0) {
        fileLogger.info('cron', 'No active feeds found');
        await execute(
            `UPDATE rss_fetch_runs SET overall_status = 'success', duration_ms = ?, completed_at = NOW() WHERE run_id = ?`,
            [Date.now() - start, runId]
        );
        return { newArticles: 0, skipped: 0, errors: 0, feedsProcessed: 0 };
    }

    fileLogger.info('cron', `Fetching ${feeds.length} active feeds`);

    const feedResults = await fetchAllFeeds(feeds);

    let totalNew = 0;
    let totalSkipped = 0;
    let totalErrors = 0;

    for (const { feedId, items, error: fetchError } of feedResults) {
        const feed = feeds.find((f: RssFeedConfig) => f.id === feedId);
        if (!feed) continue;

        let feedNew = 0;
        let feedSkipped = 0;
        const feedErrors: string[] = [];
        const itemLogs: FetchItemLog[] = [];
        if (fetchError) feedErrors.push(fetchError);

        for (const item of items) {
            try {
                const sourceLink = publisherUrl(item.link);
                if (!sourceLink) {
                    feedSkipped++;
                    itemLogs.push({ title: item.title || '(untitled item)', url: item.link || null, pubDate: item.pubDate, action: 'skipped', skipReason: 'invalid_source_url' });
                    continue;
                }

                const aiFeed = feed.category === 'ai';
                if (aiFeed && !isAiLab(feed.publisher_domain || '') && !isAiNews(item.title, item.description)) {
                    feedSkipped++;
                    itemLogs.push({ title: item.title, url: sourceLink, pubDate: item.pubDate, action: 'skipped', skipReason: 'not_ai_news' });
                    continue;
                }
                const localStory = !aiFeed && isBelgaumStory(item.title, item.description);
                const existing = await query<Array<{ id: number; status: string; feed_id: number | null; geo_status: string; category: string; discovery_method: string | null }>>(
                    'SELECT id, status, feed_id, geo_status, category, discovery_method FROM articles WHERE source_url IN (?, ?) LIMIT 1',
                    [item.link, sourceLink]
                );

                if (existing.length > 0) {
                    const article = existing[0];
                    if (article.discovery_method === 'openai_web') {
                        feedSkipped++;
                        itemLogs.push({ title: item.title, url: sourceLink, pubDate: item.pubDate, action: 'skipped', skipReason: 'already_ingested', articleId: article.id });
                        continue;
                    }
                    // Local reports can arrive through statewide or national
                    // publisher feeds; promote explicit Belagavi mentions into
                    // the local section even when the article was already seen.
                    if (localStory && article.category !== 'belgaum') {
                        await execute('UPDATE articles SET category = ? WHERE id = ?', ['belgaum', article.id]);
                    }
                    // The item URL proves feed membership, including for legacy rows.
                    const wasHeldForClassification = (article.status === 'draft' && article.geo_status === 'pending') ||
                        (article.status === 'archived' && article.geo_status === 'excluded');
                    if (article.feed_id === null || wasHeldForClassification) {
                        const affected = await execute(
                            `UPDATE articles SET feed_id = ?, publisher_domain = ?,
                             status = CASE WHEN (status = 'draft' AND geo_status = 'pending')
                                            OR (status = 'archived' AND geo_status = 'excluded')
                                           THEN 'published' ELSE status END,
                             source_name = ? WHERE id = ?`,
                            [feed.id, feed.publisher_domain, feed.publisher_name || feed.name, article.id]
                        );
                        if (affected) {
                            feedNew++;
                            itemLogs.push({ title: item.title, url: sourceLink, pubDate: item.pubDate, action: 'new', articleId: article.id });
                            continue;
                        }
                    }
                    feedSkipped++;
                    itemLogs.push({ title: item.title, url: sourceLink, pubDate: item.pubDate, action: 'skipped', skipReason: 'already_ingested', articleId: article.id });
                    continue;
                }

                let slug = generateSlug(item.title);
                const slugExists = await query<{ id: number }[]>(
                    'SELECT id FROM articles WHERE slug = ? LIMIT 1',
                    [slug]
                );
                if (slugExists.length > 0) {
                    slug = `${slug}-${Date.now()}`;
                }

                const readingTime = calculateReadingTime(item.description || item.title);

                let articleId: number;
                try {
                    articleId = await insert(
                        `INSERT INTO articles (title, slug, excerpt, content, featured_image, category, source_name, source_url, feed_id, publisher_domain, geo_status, status, featured, ai_generated, view_count, reading_time, published_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            item.title, slug, item.description || item.title, item.description || item.title,
                            item.imageUrl, localStory ? 'belgaum' : feed.category, feed.publisher_name || feed.name, sourceLink, feed.id, feed.publisher_domain, 'pending',
                            'published', false, false, 0, readingTime, item.pubDate,
                        ]
                        );
                } catch (insertErr) {
                    const msg = insertErr instanceof Error ? insertErr.message : String(insertErr);
                    if (msg.includes('Duplicate entry') && msg.includes("for key 'slug'")) {
                        articleId = await insert(
                            `INSERT INTO articles (title, slug, excerpt, content, featured_image, category, source_name, source_url, feed_id, publisher_domain, geo_status, status, featured, ai_generated, view_count, reading_time, published_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                            [
                                item.title, `${slug}-${Date.now()}`, item.description || item.title, item.description || item.title,
                            item.imageUrl, localStory ? 'belgaum' : feed.category, feed.publisher_name || feed.name, sourceLink, feed.id, feed.publisher_domain, 'pending',
                                'published', false, false, 0, readingTime, item.pubDate,
                            ]
                        );
                    } else if (msg.includes('Duplicate entry') && msg.includes("for key 'source_url'")) {
                        feedSkipped++;
                        itemLogs.push({ title: item.title, url: sourceLink, pubDate: item.pubDate, action: 'skipped', skipReason: 'duplicate_source_url' });
                        continue;
                    } else {
                        throw insertErr;
                    }
                }
                itemLogs.push({ title: item.title, url: sourceLink, pubDate: item.pubDate, action: 'new', articleId });

                feedNew++;
            } catch (itemError) {
                const errMsg = itemError instanceof Error ? itemError.message : String(itemError);
                feedErrors.push(errMsg);
                itemLogs.push({ title: item.title || '(untitled item)', url: item.link || null, pubDate: item.pubDate, action: 'error', errorMessage: errMsg });
                fileLogger.error('cron', `Insert error: "${item.title.substring(0, 60)}"`, { error: errMsg });
            }
        }

        if (!fetchError) {
            await execute('UPDATE rss_feed_config SET last_fetched_at = NOW() WHERE id = ?', [feedId]);
        }

        totalNew += feedNew;
        totalSkipped += feedSkipped;
        totalErrors += feedErrors.length;

        try {
            const logStatus = fetchError ? 'error' :
                (feedErrors.length > 0 ? (feedErrors.length === items.length ? 'error' : 'partial') : 'success');
            await insert(
                `INSERT INTO rss_fetch_logs (run_id, feed_id, feed_name, category, status, items_fetched, new_articles, skipped_articles, errors_count, error_details, duration_ms, started_at, completed_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
                [runId, feed.id, feed.name, feed.category, logStatus, items.length, feedNew, feedSkipped, feedErrors.length,
                 feedErrors.length > 0 ? feedErrors.join('\n---\n') : null, Date.now() - start, new Date(start)]
            );
        } catch { /* log failure is non-fatal */ }

        try { await saveFetchItems(runId, feed, itemLogs); }
        catch (error) { fileLogger.warn('cron', 'RSS item log write failed', { runId, feedId: feed.id, error: String(error) }); }

        fileLogger.info('cron', `Feed "${feed.name}": ${feedNew} new, ${feedSkipped} skipped, ${feedErrors.length} errors`);
    }

    const duration = Date.now() - start;
    const overallStatus = totalErrors === 0 ? 'success' : totalNew + totalSkipped === 0 ? 'error' : 'partial';
    try {
        await execute(
            `UPDATE rss_fetch_runs SET total_items_fetched = ?, total_new_articles = ?, total_skipped = ?,
             total_errors = ?, overall_status = ?, duration_ms = ?, completed_at = NOW() WHERE run_id = ?`,
            [feedResults.reduce((sum, result) => sum + result.items.length, 0), totalNew, totalSkipped, totalErrors, overallStatus, duration, runId]
        );
    } catch (error) { fileLogger.warn('cron', 'RSS run summary update failed', { runId, error: String(error) }); }
    fileLogger.info('cron', `═══ RSS fetch done in ${duration}ms — ${totalNew} new, ${totalSkipped} skipped, ${totalErrors} errors ═══`);

    return { newArticles: totalNew, skipped: totalSkipped, errors: totalErrors, feedsProcessed: feedResults.length };
}
