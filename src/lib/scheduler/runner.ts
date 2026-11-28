import { fileLogger } from '@/lib/fileLogger';
import { AI_INTERVAL_MS, AI_JOB, AI_NEWS_INTERVAL_MS, AI_NEWS_JOB, AI_NEWS_MIN_INTERVAL_MS, RSS_INTERVAL_MS, RSS_JOB } from './constants';
import { beatError, beatSuccess, claimDueHeartbeat } from './heartbeat';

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
    await runAiNewsIfDue().catch(() => undefined);
    await runAiIfDue(triggeredBy).catch(() => undefined);
}

export async function runAiNewsIfDue(manual = false) {
    const { aiDiscoveryConfigured, runAiNewsDiscovery } = await import('./ai-news-discovery');
    if (!aiDiscoveryConfigured) return { ran: false, reason: 'disabled' } as const;
    if (!(await claimDueHeartbeat(AI_NEWS_JOB, manual ? AI_NEWS_MIN_INTERVAL_MS : AI_NEWS_INTERVAL_MS))) {
        return { ran: false, reason: 'not-due' } as const;
    }
    try {
        const { query } = await import('@/lib/db');
        await query('SELECT discovery_method FROM articles LIMIT 0');
        const result = await runAiNewsDiscovery(manual ? false : undefined);
        await beatSuccess(AI_NEWS_JOB);
        fileLogger.info('ai', 'AI news discovery finished', { manual, ...result });
        return { ran: true, result } as const;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await beatError(message, AI_NEWS_JOB);
        fileLogger.error('ai', 'AI news discovery failed', { manual, error: message });
        throw error;
    }
}
