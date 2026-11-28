import { Temporal } from 'temporal-polyfill';

export const AI_NEWS_TIME_ZONE = process.env.AI_NEWS_TIME_ZONE?.trim() || 'Asia/Kolkata';

export function getPreviousDayWindow(now = new Date(), timeZone = AI_NEWS_TIME_ZONE) {
    const today = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(timeZone);
    const previousDate = today.toPlainDate().subtract({ days: 1 });
    const start = Temporal.ZonedDateTime.from(`${previousDate.toString()}T00:00[${timeZone}]`, { disambiguation: 'compatible' });
    const end = Temporal.ZonedDateTime.from(`${today.toPlainDate().toString()}T00:00[${timeZone}]`, { disambiguation: 'compatible' });
    return {
        editionDate: previousDate.toString(),
        start: new Date(start.epochMilliseconds),
        end: new Date(end.epochMilliseconds),
        timeZone,
    };
}

export function isDailyAiNewsDue(now = new Date(), timeZone = AI_NEWS_TIME_ZONE): boolean {
    const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(timeZone);
    return local.hour > 0 || (local.hour === 0 && local.minute >= 1);
}
