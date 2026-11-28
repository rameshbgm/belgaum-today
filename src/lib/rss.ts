import { isBelgaumStory } from './local-news';

/**
 * RSS Feed Parser & Validator
 * Parses RSS XML from admin-configured publisher feeds,
 * validates entries, extracts images, and returns structured items.
 */

export interface RssItem {
    title: string;
    description: string;
    link: string;
    imageUrl: string | null;
    pubDate: Date;
    guid: string;
    sourceName: string;
}

export interface RssFeedConfig {
    id: number;
    name: string;
    feed_url: string;
    category: string;
    is_active: boolean;
    last_fetched_at: Date | null;
    publisher_domain: string | null;
    publisher_name: string | null;
}

export interface FeedFetchResult {
    feedId: number;
    items: RssItem[];
    error: string | null;
}

// Large publisher feeds often expose hundreds of historical entries. Import
// the newest bounded batch on each run so shared-hosting jobs finish reliably;
// subsequent runs deduplicate those entries before saving anything.
const MAX_ITEMS_PER_FEED_RUN = 50;
// RSS feeds can publish many non-local items ahead of an occasional Belagavi
// report. Scan a bounded tail and retain those reports without doubling every
// feed's normal ingestion workload.
const MAX_ENTRIES_TO_SCAN_PER_FEED_RUN = 200;
const MAX_LOCAL_ITEMS_BEYOND_LIMIT = 20;

/**
 * Strip HTML tags and CDATA wrappers from a string
 */
function decodeXmlEntities(value: string): string {
    return value
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;|&#39;|&#x27;/gi, "'")
        .replace(/&#x2F;/gi, '/');
}

function stripHtml(html: string): string {
    // Remove CDATA wrappers
    let text = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
    // Remove HTML tags
    text = text.replace(/<[^>]*>/g, '');
    // Decode common HTML entities
    text = decodeXmlEntities(text)
        .replace(/&nbsp;/g, ' ')
        .replace(/&#160;/g, ' ');
    // Collapse whitespace
    text = text.replace(/\s+/g, ' ').trim();
    return text;
}

/**
 * Extract text content from an XML tag
 */
function extractTag(xml: string, tag: string): string | null {
    // Handle CDATA-wrapped content
    const cdataRegex = new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'i');
    const cdataMatch = xml.match(cdataRegex);
    if (cdataMatch) return cdataMatch[1].trim();

    // Handle regular content
    const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
    const match = xml.match(regex);
    return match ? match[1].trim() : null;
}

/**
 * Extract link URL from RSS item — handles RSS 2.0 plain text links,
 * CDATA-wrapped links, and Atom-style href attributes.
 */
function extractLink(itemXml: string): string | null {
    // Standard extractTag covers CDATA and normal <link>...</link>
    const fromTag = extractTag(itemXml, 'link');
    if (fromTag && fromTag.startsWith('http')) return decodeXmlEntities(fromTag);

    // Atom: <link href="..."/> or <link rel="alternate" href="..."/>
    const atomHref = itemXml.match(/<link[^>]+href=["']([^"']+)["']/i);
    if (atomHref) return decodeXmlEntities(atomHref[1]);

    // Some RSS 2.0 feeds put the URL between tags without closing properly
    // e.g. <link>https://example.com/story</link> but regex missed it
    const rawLink = itemXml.match(/<link>\s*(https?:\/\/[^\s<]+)\s*<\/link>/i);
    if (rawLink) return decodeXmlEntities(rawLink[1]);

    return fromTag; // return whatever we got (might be null)
}

/**
 * Extract image URL from media:content, enclosure, or description
 */
function extractImageUrl(itemXml: string): string | null {
    // Try media:content url attribute
    const mediaMatch = itemXml.match(/<media:content[^>]+url=["']([^"']+)["']/i);
    if (mediaMatch) return decodeXmlEntities(mediaMatch[1]);

    // Try media:thumbnail url attribute
    const thumbMatch = itemXml.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
    if (thumbMatch) return decodeXmlEntities(thumbMatch[1]);

    // Try enclosure with image type
    const enclosureTag = itemXml.match(/<enclosure\b[^>]*>/i)?.[0];
    if (enclosureTag) {
        const url = enclosureTag.match(/\burl=["']([^"']+)["']/i)?.[1];
        const type = enclosureTag.match(/\btype=["']([^"']+)["']/i)?.[1];
        if (url && (!type || type.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)(?:\?|$)/i.test(url))) return decodeXmlEntities(url);
    }

    // Try enclosure without type check (often images)
    const enclosureAnyMatch = itemXml.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
    if (enclosureAnyMatch && /\.(jpg|jpeg|png|gif|webp)/i.test(enclosureAnyMatch[1])) {
        return enclosureAnyMatch[1];
    }

    // Try to find image in description HTML
    const htmlContent = extractTag(itemXml, 'description') || extractTag(itemXml, 'content:encoded') ||
        extractTag(itemXml, 'content') || extractTag(itemXml, 'summary');
    if (htmlContent) {
        const imgMatch = htmlContent.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i);
        if (imgMatch) return decodeXmlEntities(imgMatch[1]);
    }

    return null;
}

const BROWSER_USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0',
];

function getRandomUA(): string {
    return BROWSER_USER_AGENTS[Math.floor(Math.random() * BROWSER_USER_AGENTS.length)];
}

async function fetchWithBrowserHeaders(url: string): Promise<Response> {
    const headers = {
        'User-Agent': getRandomUA(),
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/rss+xml,application/atom+xml,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
    };

    let res = await fetch(url, { headers, redirect: 'follow', next: { revalidate: 0 }, signal: AbortSignal.timeout(15_000) });

    // If blocked, retry with a different UA after short delay
    if (!res.ok && res.status === 403) {
        await new Promise(r => setTimeout(r, 500));
        res = await fetch(url, {
            headers: { ...headers, 'User-Agent': getRandomUA() },
            redirect: 'follow',
            next: { revalidate: 0 },
            signal: AbortSignal.timeout(15_000),
        });
    }

    return res;
}

/**
 * Parse RSS XML feed and return validated items
 */
export async function parseRssFeed(feedUrl: string, sourceName?: string): Promise<RssItem[]> {
    const response = await fetchWithBrowserHeaders(feedUrl);

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const feedSourceName = sourceName || new URL(feedUrl).hostname.replace(/^www\./, '');
    return parseRssDocument(await response.text(), feedSourceName);
}

export function parseRssDocument(xml: string, feedSourceName: string): RssItem[] {
    const items: RssItem[] = [];

    // Support both RSS <item> and Atom <entry> documents.
    const itemRegex = /<(?:item|entry)[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
    let match;
    let entriesScanned = 0;
    let extraLocalItems = 0;


    while ((match = itemRegex.exec(xml)) !== null) {
        entriesScanned++;
        if (entriesScanned > MAX_ENTRIES_TO_SCAN_PER_FEED_RUN) break;
        const itemXml = match[1];

        // Extract fields
        const title = extractTag(itemXml, 'title');
        const link = extractLink(itemXml);
        const description = extractTag(itemXml, 'description') || extractTag(itemXml, 'content:encoded') ||
            extractTag(itemXml, 'summary') || extractTag(itemXml, 'content');
        const pubDateStr = extractTag(itemXml, 'pubDate') || extractTag(itemXml, 'published') ||
            extractTag(itemXml, 'updated') || extractTag(itemXml, 'dc:date');
        const guid = extractTag(itemXml, 'guid') || extractTag(itemXml, 'id') || link;
        const itemSourceName = feedSourceName;

        // Validation: must have title and link at minimum
        if (!title || !link) {
            continue;
        }

        // Parse and validate publication date
        let pubDate: Date;
        if (pubDateStr) {
            pubDate = new Date(pubDateStr);
            if (isNaN(pubDate.getTime())) {
                pubDate = new Date();
            }
        } else {
            pubDate = new Date();
        }

        // Extract image
        const imageUrl = extractImageUrl(itemXml);

        // Always strip HTML from title and description to prevent raw markup in DB
        const cleanTitle = stripHtml(title);
        const cleanDescription = description ? stripHtml(description) : cleanTitle;

        // Skip if title is too short (likely invalid)
        if (cleanTitle.length < 10) {
            continue;
        }

        const localStory = isBelgaumStory(cleanTitle, cleanDescription);
        if (items.length >= MAX_ITEMS_PER_FEED_RUN && (!localStory || extraLocalItems >= MAX_LOCAL_ITEMS_BEYOND_LIMIT)) continue;

        items.push({
            title: cleanTitle,
            description: cleanDescription.length > 500
                ? cleanDescription.substring(0, 497) + '...'
                : cleanDescription,
            link: link.trim(),
            imageUrl,
            pubDate,
            guid: guid || link,
            sourceName: itemSourceName,
        });
        if (items.length > MAX_ITEMS_PER_FEED_RUN) extraLocalItems++;
    }

    if (items.length === 0 && /<(?:item|entry)(?:\s|>)/i.test(xml)) {
        throw new Error('Feed document contains entries, but none could be parsed');
    }
    return items;
}

/**
 * Fetch and parse multiple RSS feeds
 */
export async function fetchAllFeeds(
    feeds: RssFeedConfig[]
): Promise<FeedFetchResult[]> {
    return Promise.all(feeds.map(async feed => {
        try {
            return { feedId: feed.id, items: await parseRssFeed(feed.feed_url, feed.publisher_name || feed.name), error: null };
        } catch (error) {
            return {
                feedId: feed.id,
                items: [],
                error: error instanceof Error ? error.message : 'Unknown feed fetch error',
            };
        }
    }));
}
