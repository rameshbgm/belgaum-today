import { getCurrentUser } from '@/lib/auth';
import { runAiNewsIfDue } from '@/lib/scheduler/runner';
import { runRssFetch } from '@/lib/scheduler/rss-service';
import { isReadOnlyPreview } from '@/lib/preview';
import { AiNewsSearchError } from '@/lib/scheduler/ai-news-discovery';

export const maxDuration = 120;

export async function POST(request: Request) {
    const user = await getCurrentUser();
    if (user?.role !== 'admin') return Response.json({ error: 'Administrator access required.' }, { status: 403 });
    if (isReadOnlyPreview()) return Response.json({ error: 'Import is unavailable in read-only preview.' }, { status: 403 });

    const body = await request.json().catch(() => null);
    try {
        if (body?.action === 'rss') {
            const result = await runRssFetch({ categories: ['ai'], triggerType: 'manual', triggeredBy: user.email });
            return Response.json({ result });
        }
        if (body?.action !== 'discover') return Response.json({ error: 'Choose a valid import action.' }, { status: 400 });
        const job = await runAiNewsIfDue(true);
        if (!job.ran) {
            return job.reason === 'disabled'
                ? Response.json({ error: 'OpenAI discovery is disabled or the API key is missing.' }, { status: 503 })
                : Response.json({ error: 'A discovery ran recently or is still running. Try again in five minutes.' }, { status: 409 });
        }
        return Response.json({ result: job.result });
    } catch (error) {
        console.error('AI news import failed:', error instanceof Error ? error.message : String(error));
        if (error instanceof AiNewsSearchError) return Response.json({ error: error.message }, { status: 502 });
        return Response.json({ error: 'The import failed. Check the discovery status or feed activity and try again.' }, { status: 502 });
    }
}
