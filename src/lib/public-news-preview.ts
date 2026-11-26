import type { Article, PaginatedResponse } from '@/types';
import { isReadOnlyPreview } from '@/lib/preview';

const PUBLIC_ORIGIN = 'https://belgaum.today';

export function usesPublicNewsPreview(): boolean {
    return isReadOnlyPreview() && process.env.NODE_ENV === 'development' &&
        process.env.PREVIEW_PUBLIC_NEWS === '1';
}

export async function fetchPublicNews(path: '/api/articles' | '/api/search', params: URLSearchParams): Promise<Response> {
    if (!usesPublicNewsPreview()) throw new Error('Public news preview is disabled.');
    const url = new URL(path, PUBLIC_ORIGIN);
    url.search = params.toString();
    return fetch(url, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
    });
}

export async function previewArticles(category?: string, limit = 20): Promise<Article[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (category) params.set('category', category);
    try {
        const response = await fetchPublicNews('/api/articles', params);
        if (!response.ok) return [];
        const body = await response.json() as { success: boolean; data?: PaginatedResponse<Article> };
        return body.success && Array.isArray(body.data?.items) ? body.data.items : [];
    } catch (error) {
        console.error('Public preview headlines unavailable:', error instanceof Error ? error.message : error);
        return [];
    }
}
