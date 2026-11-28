// Node.js-only instrumentation for the independent RSS and AI schedules.
import {
    AI_INTERVAL_MS,
    AI_NEWS_CHECK_INTERVAL_MS,
    RSS_INTERVAL_MS,
    SCHEDULER_CHECK_INTERVAL_MS,
    STARTUP_DELAY_MS,
} from '@/lib/scheduler/constants';

let registered = false;

export async function register() {
    // Local development can read the configured database without launching
    // background ingestion jobs against it.
    if (process.env.NODE_ENV !== 'production' || process.env.DISABLE_BACKGROUND_SCHEDULER === '1' || process.env.READ_ONLY_PREVIEW === '1') return;
    if (registered) return;
    registered = true;
    const { runDueSchedulers, runScheduledAiNewsIfDue } = await import('@/lib/scheduler/runner');

    setTimeout(() => {
        void runDueSchedulers('in-process-startup');
        void runScheduledAiNewsIfDue().catch(error => console.error('[Scheduler] AI news daily run failed:', error));
        setInterval(() => void runDueSchedulers('in-process-timer'), SCHEDULER_CHECK_INTERVAL_MS);

        const scheduleDailyCheckAtMinuteBoundary = () => {
            const delay = AI_NEWS_CHECK_INTERVAL_MS - (Date.now() % AI_NEWS_CHECK_INTERVAL_MS);
            setTimeout(() => {
                void runScheduledAiNewsIfDue().catch(error => console.error('[Scheduler] AI news daily run failed:', error));
                scheduleDailyCheckAtMinuteBoundary();
            }, delay);
        };
        scheduleDailyCheckAtMinuteBoundary();
    }, STARTUP_DELAY_MS);

    console.log(
        `[Scheduler] RSS every ${RSS_INTERVAL_MS / 60000} minutes; AI every ${AI_INTERVAL_MS / 3600000} hours; AI news daily at 00:01 Asia/Kolkata (pid ${process.pid})`,
    );
}
