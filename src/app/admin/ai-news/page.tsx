import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { queryOne } from '@/lib/db';
import { AI_NEWS_JOB } from '@/lib/scheduler/constants';
import { AI_NEWS_TIME_ZONE } from '@/lib/scheduler/ai-news-window';
import { aiDiscoveryAutoPublishes, aiDiscoveryConfigured } from '@/lib/scheduler/ai-news-discovery';
import { DiscoveryActions } from './DiscoveryActions';

export default async function AdminAiNewsPage() {
    const user = await getCurrentUser();
    if (!user) redirect('/admin/login?redirect=/admin/ai-news');
    if (user.role !== 'admin' && user.role !== 'editor') redirect('/admin/dashboard');
    const lastRun = await queryOne<{ last_started_at: Date | null; last_status: string; last_error: string | null }>(
        'SELECT last_started_at, last_status, last_error FROM scheduler_heartbeat WHERE job_name = ?', [AI_NEWS_JOB],
    ).catch(() => null);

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
            <Link href="/admin/articles?category=ai&status=draft" className="inline-flex min-h-11 items-center text-primary underline">Review AI drafts</Link>
            <Link href="/admin/articles?category=ai" className="inline-flex min-h-11 items-center text-primary underline">Manage AI articles</Link>
            <Link href="/admin/agents-log?category=ai_news_discovery" className="inline-flex min-h-11 items-center text-primary underline">View discovery audit log</Link>
            <Link href="/admin/feeds" className="inline-flex min-h-11 items-center text-primary underline">Manage publisher feeds</Link>
        </nav>
    </div>;
}
