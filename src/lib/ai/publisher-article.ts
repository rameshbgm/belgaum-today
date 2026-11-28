import { publisherUrl } from '@/lib/source-policy';
import { stripHtml } from '@/lib/utils';
import { isPublicHttpsUrl, requestPublisherPage } from './public-publisher-http';

export type PublisherArticle = {
    title: string;
    description: string;
    image: string | null;
    date: Date;
    url: string;
    domain: string;
    publisher: string;
};

export function discoveryUrl(value: string): URL | null {
    const clean = publisherUrl(value);
    if (!clean) return null;
    const url = new URL(clean);
    url.hostname = url.hostname.replace(/\.$/, '');
    if (!isPublicHttpsUrl(url) || url.pathname === '/' || url.hostname === 'news.google.com') return null;
    url.hash = '';
    return url.href.length <= 1000 ? url : null;
}

function readMetadata(html: string): Map<string, string> {
    const metadata = new Map<string, string>();
    for (const [tag] of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
        const attributes = new Map([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
            .map(([, name, doubleQuoted, singleQuoted, bare]) => [name.toLowerCase(), doubleQuoted ?? singleQuoted ?? bare]));
        const field = attributes.get('property') || attributes.get('name') || attributes.get('itemprop');
        const content = attributes.get('content');
        if (field && content && !metadata.has(field.toLowerCase())) metadata.set(field.toLowerCase(), stripHtml(content));
    }
    return metadata;
}

function articleNode(value: unknown): Record<string, unknown> | undefined {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
        for (const node of value) {
            const article = articleNode(node);
            if (article) return article;
        }
        return;
    }
    const node = value as Record<string, unknown>;
    const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
    if (types.some(type => typeof type === 'string' && /(?:Article|BlogPosting)$/.test(type))) return node;
    return articleNode(node['@graph']);
}

function readArticleJson(html: string): Record<string, unknown> {
    for (const [, json] of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
        try {
            const article = articleNode(JSON.parse(json));
            if (article) return article;
        } catch { /* Continue to other publisher metadata. */ }
    }
    return {};
}

function firstText(...values: unknown[]): string {
    for (const value of values) {
        if (typeof value !== 'string') continue;
        const clean = stripHtml(value);
        if (clean) return clean;
    }
    return '';
}

function firstPublicationDate(...values: unknown[]): Date | null {
    for (const value of values) {
        if (typeof value !== 'string') continue;
        const text = value.trim();
        const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}))?$/i.exec(text);
        if (!match) continue;
        const day = new Date(`${match[1]}T00:00:00Z`);
        if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== match[1]) continue;
        const date = new Date(text);
        if (Number.isFinite(date.getTime())) return date;
    }
    return null;
}

function imageUrl(value: unknown, base: URL): string | null {
    if (Array.isArray(value)) return value.map(item => imageUrl(item, base)).find(Boolean) ?? null;
    if (value && typeof value === 'object') {
        const image = value as Record<string, unknown>;
        return imageUrl(image.url ?? image.contentUrl, base);
    }
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
        const parsed = new URL(value, base);
        return isPublicHttpsUrl(parsed) && parsed.href.length <= 500 ? parsed.href : null;
    } catch { return null; }
}

function publisherName(value: unknown): string {
    if (Array.isArray(value)) return value.map(publisherName).find(Boolean) || '';
    if (value && typeof value === 'object') return firstText((value as Record<string, unknown>).name);
    return firstText(value);
}

export function parsePublisherArticle(html: string, url: URL, now: Date, publicationWindow?: { start: Date; end: Date }): PublisherArticle | null {
    const metadata = readMetadata(html);
    const article = readArticleJson(html);
    const title = firstText(article.headline, metadata.get('og:title'), metadata.get('twitter:title')).slice(0, 255);
    const date = firstPublicationDate(article.datePublished, metadata.get('article:published_time'), metadata.get('datepublished'), metadata.get('pubdate'));
    if (!title || !date) return null;
    if (publicationWindow) {
        if (date < publicationWindow.start || date >= publicationWindow.end) return null;
    } else {
        const age = now.getTime() - date.getTime();
        if (age < -60 * 60_000 || age > 48 * 60 * 60_000) return null;
    }

    const domain = url.hostname.replace(/^www\./, '');
    const canonical = discoveryUrl(metadata.get('og:url') || '');
    return {
        title,
        description: firstText(metadata.get('og:description'), metadata.get('description'), article.description, title).slice(0, 500),
        image: imageUrl(metadata.get('og:image'), url) || imageUrl(article.image, url) || imageUrl(metadata.get('twitter:image'), url),
        date,
        url: canonical && canonical.hostname.replace(/^www\./, '') === domain ? canonical.href : url.href,
        domain,
        publisher: firstText(publisherName(article.publisher), metadata.get('og:site_name'), domain).slice(0, 100),
    };
}

export async function readPublisherArticle(url: URL, now: Date, publicationWindow?: { start: Date; end: Date }): Promise<PublisherArticle | null> {
    try {
        const signal = AbortSignal.timeout(6500);
        let currentUrl = discoveryUrl(url.href);
        for (let attempt = 0; currentUrl && attempt < 3; attempt++) {
            const page = await requestPublisherPage(currentUrl, signal);
            if (!page) return null;
            if ('html' in page) return parsePublisherArticle(page.html, currentUrl, now, publicationWindow);
            currentUrl = discoveryUrl(new URL(page.redirect, currentUrl).href);
        }
    } catch {
        // A publisher outage or invalid redirect should not stop the import.
    }
    return null;
}
