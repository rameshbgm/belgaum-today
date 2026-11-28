import { fileLogger } from '@/lib/fileLogger';
import { AI_INTERVAL_MS, AI_JOB, AI_NEWS_JOB, AI_NEWS_MANUAL_JOB, AI_NEWS_MIN_INTERVAL_MS, RSS_INTERVAL_MS, RSS_JOB } from './constants';
import { beatError, beatSuccess, claimDueHeartbeat } from './heartbeat';
import { AI_NEWS_TIME_ZONE, getPreviousDayWindow, isDailyAiNewsDue } from './ai-news-window';

let rssRunning = false;
let aiRunning = false;
export type ScheduledResult<T> = { ran: false; reason: 'not-due' | 'already-running' } | { ran: true; result: T };

export async function runRssIfDue(triggeredBy = 'scheduler'): Promise<ScheduledResult<Awaited<ReturnType<typeof import('./rss-service')['runRssFetch']>>>> {
    if (rssRunning) return { ran: false, reason: 'already-running' };
    if (!(await claimDueHeartbeat(RSS_JOB, RSS_INTERVAL_MS))) return { ran: false, reason: 'not-due' };
    rssRunning = true;
    try {
        const { runRssFetch } = await import('./rss-service');
        const { runStoryTracker } = await import('./story-tracker');
        const result = await runRssFetch({ triggerType: 'scheduled', triggeredBy });
        if (result.errors > 0) throw new Error(`RSS completed with ${result.errors} feed or item error(s)`);
        await runStoryTracker();
        await beatSuccess(RSS_JOB);
        return { ran: true, result };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await beatError(message, RSS_JOB);
        fileLogger.error('cron', 'Scheduled RSS run failed', { triggeredBy, error: message });
        throw error;
    } finally { rssRunning = false; }
}

export async function runAiIfDue(triggeredBy = 'scheduler'): Promise<ScheduledResult<Awaited<ReturnType<typeof import('./trending-service')['runTrendingAnalysis']>>>> {
    if (aiRunning) return { ran: false, reason: 'already-running' };
    if (!(await claimDueHeartbeat(AI_JOB, AI_INTERVAL_MS))) return { ran: false, reason: 'not-due' };
    aiRunning = true;
    try {
        const { runTrendingAnalysis } = await import('./trending-service');
        const result = await runTrendingAnalysis({ triggerType: 'scheduled', triggeredBy });
        if (result.failures > 0) throw new Error(`AI analysis failed for ${result.failures} categor${result.failures === 1 ? 'y' : 'ies'}`);
        await beatSuccess(AI_JOB);
        return { ran: true, result };
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await beatError(message, AI_JOB);
        fileLogger.error('ai', 'Scheduled AI analysis failed', { triggeredBy, error: message });
        throw error;
    } finally { aiRunning = false; }
}

export async function runDueSchedulers(triggeredBy = 'scheduler'): Promise<void> {
    await runRssIfDue(triggeredBy).catch(() => undefined);
    await runAiIfDue(triggeredBy).catch(() => undefined);
}

async function writeAiNewsAudit(input: {
    trigger: 'manual' | 'scheduled';
    status: 'success' | 'error';
    startedAt: number;
    editionDate: string;
    window: { start: Date; end: Date; timeZone: string };
    result?: Awaited<ReturnType<typeof import('./ai-news-discovery')['runAiNewsDiscovery']>>;
    error?: string;
}) {
    const { aiDiscoveryModel } = await import('./ai-news-discovery');
    const requestSummary = JSON.stringify({
        trigger: input.trigger,
        editionDate: input.editionDate,
        timeZone: input.window.timeZone,
        publicationWindow: { start: input.window.start.toISOString(), endExclusive: input.window.end.toISOString() },
    });
    const responseSummary = input.result ? JSON.stringify(input.result) : null;
    await (await import('@/lib/db')).execute(
        `INSERT INTO ai_agent_logs
         (provider, model, category, status, input_articles, output_trending, duration_ms, error_message, request_summary, response_summary)
         VALUES ('openai', ?, 'ai_news_discovery', ?, ?, ?, ?, ?, ?, ?)`,
        [aiDiscoveryModel, input.status, input.result?.citations ?? 0, input.result?.saved ?? 0,
            Math.min(Date.now() - input.startedAt, 2_147_483_647), input.error?.slice(0, 4000) ?? null,
            requestSummary, responseSummary],
    );
}

export async function runAiNewsIfDue(manual = false) {
    const { aiDiscoveryConfigured, runAiNewsDiscovery } = await import('./ai-news-discovery');
    if (!aiDiscoveryConfigured) return { ran: false, reason: 'disabled' } as const;
    const job = manual ? AI_NEWS_MANUAL_JOB : AI_NEWS_JOB;
    const lockMs = manual ? AI_NEWS_MIN_INTERVAL_MS : 30 * 60_000;
    if (!(await claimDueHeartbeat(job, lockMs))) {
        return { ran: false, reason: 'not-due' } as const;
    }
    const startedAt = Date.now();
    const discoveryNow = new Date();
    const window = getPreviousDayWindow(discoveryNow, AI_NEWS_TIME_ZONE);
    try {
        const { query } = await import('@/lib/db');
        await query('SELECT discovery_method FROM articles LIMIT 0');
        const result = await runAiNewsDiscovery(manual ? false : undefined, discoveryNow);
        await writeAiNewsAudit({ trigger: manual ? 'manual' : 'scheduled', status: 'success', startedAt,
            editionDate: result.editionDate, window, result });
        await beatSuccess(job);
        fileLogger.info('ai', 'AI news discovery finished', { manual, ...result });
        return { ran: true, result } as const;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await writeAiNewsAudit({ trigger: manual ? 'manual' : 'scheduled', status: 'error', startedAt,
            editionDate: window.editionDate, window, error: message }).catch(auditError => {
            fileLogger.error('ai', 'AI news audit log insert failed', { error: auditError instanceof Error ? auditError.message : String(auditError) });
        });
        await beatError(message, job);
        fileLogger.error('ai', 'AI news discovery failed', { manual, error: message });
        throw error;
    }
}

export async function runScheduledAiNewsIfDue(now = new Date()) {
    if (!isDailyAiNewsDue(now, AI_NEWS_TIME_ZONE)) return { ran: false, reason: 'not-due' } as const;
    const window = getPreviousDayWindow(now, AI_NEWS_TIME_ZONE);
    const { query } = await import('@/lib/db');
    const successfulRun = await query<Array<{ id: number }>>(
        `SELECT id FROM ai_agent_logs
         WHERE category = 'ai_news_discovery' AND status = 'success'
           AND request_summary LIKE ? AND request_summary LIKE ?
         ORDER BY id DESC LIMIT 1`,
        [`%"trigger":"scheduled"%`, `%"editionDate":"${window.editionDate}"%`],
    );
    if (successfulRun.length) return { ran: false, reason: 'already-complete' } as const;
    return runAiNewsIfDue(false);
}
