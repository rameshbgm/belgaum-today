import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { withLogging } from '@/lib/withLogging';
import { generateSlug, calculateReadingTime } from '@/lib/utils';
import { FEED_CATEGORIES } from '@/types';
import { publisherDomainUrl, publisherUrl, assertSourcePolicyConfigured, isBlockedSource } from '@/lib/source-policy';
import type { Article } from '@/types';

export const dynamic = 'force-dynamic';

export const GET = withLogging(async (_request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const user = await getCurrentUser();
    if (user?.role !== 'admin' && user?.role !== 'editor') return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 403 });
    const { id } = await params;
    const [article] = await query<Article[]>('SELECT * FROM articles WHERE id = ? LIMIT 1', [id]);
    return article ? NextResponse.json({ success: true, data: article })
        : NextResponse.json({ success: false, error: 'Article not found' }, { status: 404 });
});

/**
 * PUT /api/admin/articles/[id] — Update an article
 */
export const PUT = withLogging(async (request: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const resolvedParams = await context?.params;
    const id = resolvedParams?.id;

    if (!id) {
        return NextResponse.json({ success: false, error: 'Missing article ID' }, { status: 400 });
    }

    try {
        const user = await getCurrentUser();
        if (!user || (user.role !== 'admin' && user.role !== 'editor')) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const {
            title, excerpt, content, featured_image, category,
            source_name, source_url, status, featured, tags, published_at, requires_review,
        } = body;

        assertSourcePolicyConfigured();
        const current = await query<Array<{ title: string; source_name: string; source_url: string; category: string; publisher_domain: string | null; discovery_method: string | null }>>(
            'SELECT title, source_name, source_url, category, publisher_domain, discovery_method FROM articles WHERE id = ? LIMIT 1', [id]
        );
        if (!current[0]) return NextResponse.json({ success: false, error: 'Article not found' }, { status: 404 });
        if (source_url !== undefined && current[0].publisher_domain && !publisherDomainUrl(source_url, current[0].publisher_domain)) {
            return NextResponse.json({ success: false, error: 'Source URL must remain on the publisher domain' }, { status: 422 });
        }
        const nextTitle = title ?? current[0].title;
        const nextCategory = category ?? current[0].category;
        if (!FEED_CATEGORIES.includes(nextCategory) ||
            isBlockedSource(source_url ?? current[0].source_url, `${source_name ?? current[0].source_name} ${nextTitle}`)) {
            return NextResponse.json({ success: false, error: 'This category, language, or publisher is not eligible for publication' }, { status: 422 });
        }

        const updates: string[] = [];
        const values: unknown[] = [];

        if (title !== undefined) {
            updates.push('title = ?');
            values.push(title);
            if (!current[0].discovery_method && title !== current[0].title) {
                updates.push('slug = ?');
                values.push(generateSlug(title));
            }
        }
        if (excerpt !== undefined) { updates.push('excerpt = ?'); values.push(excerpt); }
        if (content !== undefined) {
            updates.push('content = ?', 'reading_time = ?');
            values.push(content, calculateReadingTime(content));
        }
        if (featured_image !== undefined) {
            const image = featured_image ? publisherUrl(featured_image) : null;
            if (featured_image && (!image || image.length > 500)) {
                return NextResponse.json({ success: false, error: 'Enter a valid image URL.' }, { status: 422 });
            }
            updates.push('featured_image = ?'); values.push(image);
        }
        if (category !== undefined) { updates.push('category = ?'); values.push(category); }
        if (source_name !== undefined) { updates.push('source_name = ?'); values.push(source_name); }
        if (source_url !== undefined) { updates.push('source_url = ?'); values.push(source_url); }
        if (featured !== undefined) { updates.push('featured = ?'); values.push(featured ? 1 : 0); }
        if (published_at !== undefined) {
            const date = typeof published_at === 'string' ? new Date(published_at) : null;
            if (!date || !Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1970 || date.getUTCFullYear() >= 2038) {
                return NextResponse.json({ success: false, error: 'Enter a valid publication date and time.' }, { status: 422 });
            }
            updates.push('published_at = ?'); values.push(date);
        }
        if (requires_review !== undefined || (status === 'published' && current[0].discovery_method)) {
            updates.push('requires_review = ?'); values.push(status === 'published' ? false : Boolean(requires_review));
        }
        if (status !== undefined) {
            updates.push('status = ?');
            values.push(status);
            if (status === 'published' && published_at === undefined) {
                updates.push('published_at = COALESCE(published_at, NOW())');
            } else if (status === 'draft' && published_at === undefined && nextCategory !== 'ai' && !current[0].discovery_method) {
                updates.push('published_at = NULL');
            }
        }

        if (updates.length === 0) {
            return NextResponse.json({ success: false, error: 'No fields to update' }, { status: 400 });
        }

        values.push(id);
        const affected = await execute(
            `UPDATE articles SET ${updates.join(', ')}, updated_at = NOW() WHERE id = ?`,
            values
        );

        if (affected === 0) {
            return NextResponse.json({ success: false, error: 'Article not found' }, { status: 404 });
        }

        // Sync tags if provided
        if (Array.isArray(tags)) {
            await execute('DELETE FROM article_tags WHERE article_id = ?', [id]);
            for (const tagName of tags) {
                const trimmed = typeof tagName === 'string' ? tagName.trim() : '';
                if (!trimmed) continue;
                const tagSlug = generateSlug(trimmed);
                await execute(
                    'INSERT INTO tags (name, slug) VALUES (?, ?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',
                    [trimmed, tagSlug]
                );
                const tagRows = await query<[{ id: number }]>(
                    'SELECT id FROM tags WHERE slug = ? LIMIT 1',
                    [tagSlug]
                );
                if (tagRows[0]) {
                    await execute(
                        'INSERT IGNORE INTO article_tags (article_id, tag_id) VALUES (?, ?)',
                        [id, tagRows[0].id]
                    );
                }
            }
        }

        return NextResponse.json({ success: true, data: { id: parseInt(id) } });
    } catch (error) {
        console.error('Error updating article:', error);
        return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
    }
});

/**
 * DELETE /api/admin/articles/[id] — Delete an article
 */
export const DELETE = withLogging(async (request: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const resolvedParams = await context?.params;
    const id = resolvedParams?.id;

    if (!id) {
        return NextResponse.json({ success: false, error: 'Missing article ID' }, { status: 400 });
    }

    try {
        const user = await getCurrentUser();
        if (!user || user.role !== 'admin') {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const affected = await execute('DELETE FROM articles WHERE id = ?', [id]);
        if (affected === 0) {
            return NextResponse.json({ success: false, error: 'Article not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, data: { deleted: true } });
    } catch (error) {
        console.error('Error deleting article:', error);
        return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
    }
});
