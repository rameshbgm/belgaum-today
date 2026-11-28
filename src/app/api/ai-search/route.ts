import { AiSearchBusy, normalizeAiSearch, searchAiNews } from '@/lib/ai-news';

export async function GET(request: Request) {
    const query = normalizeAiSearch(new URL(request.url).searchParams.get('q') ?? '');
    if (query.length < 2 || query.length > 100) {
        return Response.json({ error: 'Enter a topic between 2 and 100 characters.' }, { status: 400 });
    }

    try {
        const items = await searchAiNews(query);
        return Response.json({ items });
    } catch (error) {
        if (error instanceof AiSearchBusy) {
            return Response.json({ error: 'Web search is busy. Try again in a moment.' }, { status: 503 });
        }
        return Response.json({ error: 'Web search is temporarily unavailable. Try again or open Bing News.' }, { status: 502 });
    }
}
