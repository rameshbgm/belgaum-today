import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { query, queryOne } from '@/lib/db';
import { AI_NEWS_JOB } from '@/lib/scheduler/constants';
import { AI_NEWS_TIME_ZONE } from '@/lib/scheduler/ai-news-window';
import { aiDiscoveryAutoPublishes, aiDiscoveryConfigured } from '@/lib/scheduler/ai-news-discovery';
import { NewsPhoto } from '@/components/articles/NewsPhoto';
import { DiscoveryActions } from './DiscoveryActions';

type AiArticleRow = {
    id: number;
    title: string;
    excerpt: string;
    featured_image: string | null;
    source_name: string;
    source_url: string;
    status: string;
    published_at: Date | string | null;
};

export default async function AdminAiNewsPage() {
    const user = await getCurrentUser();
    if (!user) redirect('/admin/login?redirect=/admin/ai-news');
    if (user.role !== 'admin' && user.role !== 'editor') redirect('/admin/dashboard');
    const lastRun = await queryOne<{ last_started_at: Date | null; last_status: string; last_error: string | null }>(
        'SELECT last_started_at, last_status, last_error FROM scheduler_heartbeat WHERE job_name = ?', [AI_NEWS_JOB],
    ).catch(() => null);
    const aiArticles = await query<AiArticleRow[]>(
        `SELECT id, title, excerpt, featured_image, source_name, source_url, status, published_at
         FROM articles WHERE category = 'ai' ORDER BY COALESCE(published_at, created_at) DESC LIMIT 12`,
    ).catch(() => []);

    return <div className="space-y-6">
        <header>
            <h1 className="text-2xl font-bold">AI News</h1>
            <p className="mt-2 text-muted">Discover AI stories, review publisher details, and manage the articles in the AI section.</p>
        </header>
        <section className="space-y-4 rounded-xl border border-hairline bg-surface p-5" aria-labelledby="discovery-heading">
            <div>
                <h2 id="discovery-heading" className="text-lg font-semibold">News discovery</h2>
                <p className="mt-2 text-muted">{aiDiscoveryConfigured
                    ? `OpenAI searches the public web every day at 00:01 (${AI_NEWS_TIME_ZONE}) for stories published during the previous local calendar day. The publisher date, article page and source citation are checked before saving. Scheduled discoveries are ${aiDiscoveryAutoPublishes ? 'published after verification' : 'saved as drafts'}.`
                    : 'OpenAI discovery is disabled or its API key is unavailable.'}</p>
                <p className="mt-2 text-muted">Each saved story includes an OpenAI-written detailed summary and the publisher’s image when available. Manual web searches save drafts for review.</p>
            </div>
            {lastRun?.last_started_at && <p className="text-sm">
                Last discovery <time dateTime={lastRun.last_started_at.toISOString()}>{new Intl.DateTimeFormat('en-IN', {
                    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
                }).format(lastRun.last_started_at)}</time> ({lastRun.last_status})
                {lastRun.last_error && <span className="block text-muted">{lastRun.last_error}</span>}
            </p>}
            {user.role === 'admin' && <DiscoveryActions configured={aiDiscoveryConfigured} />}
        </section>
        <nav aria-label="Manage AI news" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/admin/ai-news/new" className="inline-flex min-h-11 items-center text-primary underline">Add AI article</Link>
            <Link href="/admin/articles?category=ai&status=draft" className="inline-flex min-h-11 items-center text-primary underline">Review AI drafts</Link>
            <Link href="/admin/articles?category=ai" className="inline-flex min-h-11 items-center text-primary underline">Manage AI articles</Link>
            <Link href="/admin/agents-log?category=ai_news_discovery" className="inline-flex min-h-11 items-center text-primary underline">View discovery audit log</Link>
            <Link href="/admin/feeds" className="inline-flex min-h-11 items-center text-primary underline">Manage publisher feeds</Link>
        </nav>
        <section aria-labelledby="stored-ai-news-heading" className="space-y-4">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 id="stored-ai-news-heading" className="text-lg font-semibold">Stored AI articles</h2>
                    <p className="mt-1 text-sm text-muted">The newest 12 AI stories saved in the article database.</p>
                </div>
                <Link href="/admin/articles?category=ai" className="inline-flex min-h-11 items-center text-primary underline">View all AI articles</Link>
            </header>
            {aiArticles.length ? <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-surface">
                {aiArticles.map(article => {
                    const date = article.published_at ? new Date(article.published_at) : null;
                    return <li key={article.id} className="grid gap-4 p-4 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:items-center sm:p-5">
                        <div className="h-16 w-20 overflow-hidden rounded-md bg-background">
                            <NewsPhoto src={article.featured_image} alt={article.featured_image ? `Image for ${article.title}` : ''} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <h3 className="font-semibold leading-snug"><Link href={`/admin/articles/${article.id}/edit`} className="hover:underline">{article.title}</Link></h3>
                                <span className="rounded-full border border-hairline px-2 py-0.5 text-xs capitalize">{article.status}</span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-sm text-muted">{article.excerpt}</p>
                            <p className="mt-1 text-sm text-muted">{article.source_name}{date && Number.isFinite(date.getTime()) ? ` · ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: AI_NEWS_TIME_ZONE }).format(date)}` : ''}</p>
                        </div>
                        <div className="flex flex-wrap gap-4 sm:justify-end">
                            <Link href={`/admin/articles/${article.id}/edit`} className="inline-flex min-h-11 items-center text-primary underline">Edit</Link>
                            <a href={article.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">Original source</a>
                        </div>
                    </li>;
                })}
            </ul> : <p className="rounded-xl border border-hairline bg-surface p-5 text-muted">No AI articles have been saved yet. Discover stories or add a sourced article.</p>}
        </section>
    </div>;
}
