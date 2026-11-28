import { distinctStories } from './story-clusters';
import { parseRssDocument, type RssItem } from './rss';
import { publisherUrl } from './source-policy';
import { query } from './db';
import { previewArticles, usesPublicNewsPreview } from './public-news-preview';
import { isAiLab } from './ai-news-topics';
import type { Article } from '@/types';

const topics = [
    ['Models & tools', /\b(models?|tools?|agents?|chatbots?|llms?|chatgpt|gemini|claude|copilot|releases?|launches?)\b/i],
    ['Research', /\b(research|papers?|benchmarks?|science|scientists?|studies|training|evaluation)\b/i],
    ['Policy', /\b(polic(?:y|ies)|laws?|rules?|regulat\w*|safety|copyright|court|government|export controls?)\b/i],
    ['Business', /\b(business|funding|deals?|invest\w*|startups?|chips?|data cent(?:er|re)s?|companies|markets?|enterprise)\b/i],
    ['India', /\b(india(?:n|ai)?|bengaluru|bangalore|delhi|mumbai|hyderabad|karnataka|belagavi|belgaum)\b/i],
] as const;

export type AiTopic = (typeof topics)[number][0];
export const AI_TOPICS = topics.map(([topic]) => topic);

export type AiSearchResult = {
    title: string;
    url: string;
    publisher: string;
    date: string;
};

export type AiStory = AiSearchResult & Pick<Article, 'id' | 'excerpt' | 'content' | 'featured_image' | 'source_name' | 'source_url' | 'view_count'> & {
    kind: 'Reporting' | 'Announcement';
    topics: AiTopic[];
};

const newsSearchUrl = 'https://www.bing.com/news/search';

export async function getAiBriefing(): Promise<AiStory[]> {
    try {
        const rows = usesPublicNewsPreview() ? await previewArticles('ai', 60) : await query<Article[]>(
            `SELECT id, title, excerpt, content, featured_image, source_name, source_url, published_at, created_at, view_count
             FROM public_articles WHERE category = 'ai' AND status = 'published'
             AND source_url NOT LIKE 'https://news.google.com/%'
             ORDER BY COALESCE(published_at, created_at) DESC, id DESC LIMIT 60`,
        );
        const seenUrls = new Set<string>();
        return distinctStories(rows.flatMap<AiStory>(article => {
            const url = publisherUrl(article.source_url);
            const date = new Date(article.published_at ?? article.created_at);
            if (!url || !Number.isFinite(date.getTime()) || seenUrls.has(url)) return [];
            seenUrls.add(url);
            const text = `${article.title} ${article.excerpt || ''}`;
            const domain = new URL(url).hostname.replace(/^www\./, '');
            return [{
                id: article.id,
                title: article.title,
                url,
                publisher: article.source_name,
                source_name: article.source_name,
                source_url: url,
                date: date.toISOString(),
                excerpt: article.excerpt || '',
                content: article.content || article.excerpt || '',
                featured_image: article.featured_image,
                view_count: article.view_count,
                kind: isAiLab(domain) ? 'Announcement' : 'Reporting',
                topics: topics.filter(([, pattern]) => pattern.test(text)).map(([topic]) => topic),
            }];
        }));
    } catch (error) {
        console.error('AI headlines unavailable:', error instanceof Error ? error.message : String(error));
        return [];
    }
}

function searchPublisherUrl(item: RssItem): string | null {
    const normalized = publisherUrl(item.link);
    if (!normalized) return null;

    const url = new URL(normalized);
    if (url.hostname === 'bing.com' || url.hostname.endsWith('.bing.com')) {
        const target = url.pathname === '/news/apiclick.aspx' ? url.searchParams.get('url') : null;
        return target ? publisherUrl(target) : null;
    }
    return normalized;
}

export function normalizeAiSearch(query: string): string {
    return query.trim().replace(/\s+/g, ' ');
}

const searchCache = new Map<string, { expiresAt: number; items: AiSearchResult[] }>();
const activeSearches = new Map<string, Promise<AiSearchResult[]>>();

export class AiSearchBusy extends Error {}

export async function searchAiNews(query: string): Promise<AiSearchResult[]> {
    const key = query.toLowerCase();
    const cached = searchCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.items;

    const active = activeSearches.get(key);
    if (active) return active;
    if (activeSearches.size >= 4) throw new AiSearchBusy();

    const request = fetchAiSearch(query).then(items => {
        searchCache.delete(key);
        const oldest = searchCache.keys().next().value;
        if (searchCache.size >= 64 && oldest !== undefined) searchCache.delete(oldest);
        searchCache.set(key, { expiresAt: Date.now() + 5 * 60_000, items });
        return items;
    }).finally(() => activeSearches.delete(key));
    activeSearches.set(key, request);
    return request;
}

async function fetchAiSearch(query: string): Promise<AiSearchResult[]> {
    const url = new URL(newsSearchUrl);
    url.searchParams.set('q', `artificial intelligence ${query}`);
    url.searchParams.set('format', 'rss');
    const response = await fetch(url, {
        headers: { Accept: 'application/rss+xml, application/xml, text/xml', 'User-Agent': 'Mozilla/5.0 (compatible; BelgaumToday/1.0)' },
        cache: 'no-store',
        signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) throw new Error(`News search returned HTTP ${response.status}`);
    const xml = await response.text();
    if (!/<rss\b/i.test(xml)) throw new Error('News search returned an unexpected response');

    const results = parseRssDocument(xml, 'Bing News').flatMap<AiSearchResult>(item => {
        const publisherLink = searchPublisherUrl(item);
        if (!publisherLink) return [];
        return [{
            title: item.title,
            url: publisherLink,
            publisher: new URL(publisherLink).hostname.replace(/^www\./, ''),
            date: item.pubDate.toISOString(),
        }];
    });
    return distinctStories(results).slice(0, 10);
}
