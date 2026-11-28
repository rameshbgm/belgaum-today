import { previewArticles, usesPublicNewsPreview } from '@/lib/public-news-preview';
import Link from 'next/link';
import './home.css';
import type { Metadata } from 'next';
import { cache } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { HomeStoryCarousel } from '@/components/home/HomeStoryCarousel';
import { NewsRow } from '@/components/articles/NewsRow';
import { NewsPhoto } from '@/components/articles/NewsPhoto';
import { PublisherLink } from '@/components/articles/PublisherLink';
import { PublisherMetadata } from '@/components/articles/PublisherMetadata';
import { ArticleViewCount } from '@/components/articles/ArticleViewCount';
import { TrackingProvider } from '@/components/TrackingProvider';
import { query } from '@/lib/db';
import { distinctStories } from '@/lib/story-clusters';
import { reviveSchedulerIfStale } from '@/lib/scheduler/recovery';
import { Article, CATEGORY_META, TOP_LEVEL_CATEGORIES, type Category } from '@/types';
import { dateFromBriefing, listDailyBriefings } from '@/lib/daily-briefings';
import { publisher, safeJsonLd } from '@/lib/seo';
import { SITE_URL } from '@/lib/site-url';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
    const [lead] = await aiRankedInCategory('india');
    const title = 'India News & Daily Briefing | Belgaum Today';
    const description = 'Follow India’s important stories with AI-selected headlines, dated daily briefings, and linked publisher reports across business, technology and Belagavi.';
    const images = lead?.featured_image ? [{ url: lead.featured_image }] : [{ url: '/images/belgaum-today-logo.png' }];
    return { title: { absolute: title }, description, alternates: { canonical: '/' },
        openGraph: { title, description, url: '/', type: 'website', images },
        twitter: { card: 'summary_large_image', title, description, images },
    };
}

const descriptions: Record<string, string> = {
    ai: 'Model releases, research and AI policy around the world.',
    india: 'The national conversation.',
    business: 'Markets, enterprise and the economy.',
    technology: 'Ideas shaping what comes next.',
    sports: 'The games. The people. The moments.',
    entertainment: 'Cinema, culture and what’s on.',
    belgaum: 'Stories from closer to home.',
};

const homeSections = [
    ...TOP_LEVEL_CATEGORIES.map(category => ({
        href: `/${category}`,
        name: CATEGORY_META[category].name,
        description: descriptions[category],
    })),
    { href: '/briefing', name: "Today's briefing", description: 'A daily read of the stories that matter.' },
];

const aiRankedInCategory = cache(async (category: string): Promise<Article[]> => {
    if (usesPublicNewsPreview()) return distinctStories(await previewArticles(category, 12));
    try {
        return distinctStories(await query<Article[]>(
            `SELECT a.* FROM trending_articles t JOIN public_articles a ON a.id = t.article_id
             WHERE t.category = ? AND a.category = ? AND a.status = 'published'
             AND a.source_url NOT LIKE 'https://news.google.com/%'
             AND t.expires_at > NOW()
             AND COALESCE(a.published_at, a.created_at) >= NOW() - INTERVAL 7 DAY
             ORDER BY t.rank_position LIMIT 7`, [category, category],
        ));
    } catch (error) {
        console.error('Home headlines unavailable:', error instanceof Error ? error.message : error);
        return [];
    }
});

async function latestInCategory(category: Category): Promise<Article | undefined> {
    if (usesPublicNewsPreview()) return (await previewArticles(category, 1))[0];
    try {
        const rows = await query<Article[]>(`SELECT * FROM public_articles
            WHERE status = 'published' AND category = ?
            AND source_url NOT LIKE 'https://news.google.com/%'
            ORDER BY COALESCE(published_at, created_at) DESC LIMIT 1`, [category]);
        return rows[0];
    } catch (error) {
        console.error(`Headlines unavailable for ${category}:`, error instanceof Error ? error.message : error);
        return undefined;
    }
}

export default async function HomePage() {
    void reviveSchedulerIfStale();
    const [sections, localStory, aiStory, editions] = await Promise.all([
        Promise.all(['india', 'business', 'technology'].map(aiRankedInCategory)),
        latestInCategory('belgaum'),
        latestInCategory('ai'),
        usesPublicNewsPreview() ? [] : listDailyBriefings(1).catch(() => []),
    ]);
    const [india, business, technology] = sections;
    // Keep the first briefing story distinct from the lead visible on arrival.
    const previews = [india[1] ?? india[0], business[0], technology[0], aiStory]
        .filter((article): article is Article => Boolean(article));
    const coverStories = india.slice(0, 5).map(({ id, title, featured_image, source_name, source_url, published_at, created_at, view_count }) => ({
        id, title, featured_image, source_name, source_url, published_at, created_at, view_count,
    }));
    const edition = editions[0];
    const today = new Date();
    const dateline = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(today);

    return <TrackingProvider category="home">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd({
            '@context': 'https://schema.org', '@graph': [publisher, {
                '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: 'Belgaum Today', url: SITE_URL,
                description: 'India news and daily briefings with linked publisher reports.', publisher: { '@id': publisher['@id'] },
                inLanguage: 'en-IN',
            }],
        }) }} />
        <div className="container home-front">
            <header className="home-edition">
                <h1>Top stories</h1>
                <time dateTime={today.toISOString()}>{dateline}</time>
            </header>
            <div className="home-front-grid">
                {coverStories.length ? <HomeStoryCarousel stories={coverStories} aiSelected={!usesPublicNewsPreview()} /> :
                    <div className="home-empty" role="status"><h2>Top stories are temporarily unavailable</h2><Link href="/india" className="text-action">Browse India news <ArrowRight size={18} aria-hidden="true" /></Link></div>}
                <section className="home-briefing" aria-labelledby="home-briefing-heading">
                    <h2 id="home-briefing-heading">Today&rsquo;s briefing</h2>
                    <p>Key stories from India, business, technology and AI.</p>
                    {previews.length ? previews.map(article => <NewsRow key={article.id} article={article} excerpt={false} />) :
                        <p role="status">Briefing highlights are temporarily unavailable.</p>}
                    <div className="home-edition-links">
                        <Link className="primary-action" href="/briefing">Read the briefing <ArrowRight size={18} aria-hidden="true" /></Link>
                        {edition && <Link href={`/briefing/${dateFromBriefing(edition)}`}>{edition.title}</Link>}
                        <Link href="/briefing/archive">Daily briefing archive <ArrowRight size={16} aria-hidden="true" /></Link>
                    </div>
                </section>
            </div>
        </div>

        <section id="explore" className="home-discover" aria-labelledby="home-discover-heading">
            <div className="container home-discover-inner">
                <h2 id="home-discover-heading">Browse by section</h2>
                <nav className="home-category-index" aria-label="Explore news sections">{homeSections.map(section => <Link key={section.href} href={section.href}><div><span>{section.name}</span><p>{section.description}</p></div><ArrowUpRight size={26} aria-hidden="true" /></Link>)}</nav>
            </div>
        </section>

        <section className="container home-local" aria-labelledby="home-local-heading">
            <div className="home-local-intro"><h2 id="home-local-heading">Belgaum news</h2><p>Local reporting from Belgaum and around Belagavi district.</p><Link className="text-action" href="/belgaum">Explore Belgaum <ArrowRight size={20} aria-hidden="true" /></Link></div>
            {localStory ? <article className="home-local-story">
                {localStory.featured_image && <PublisherLink article={localStory} className="home-local-photo" ariaLabel={localStory.title}><NewsPhoto src={localStory.featured_image} /></PublisherLink>}
                <h3><PublisherLink article={localStory}>{localStory.title}</PublisherLink></h3>
                <div className="story-metadata"><PublisherMetadata article={localStory} /><ArticleViewCount count={localStory.view_count} /></div>
            </article> : null}
        </section>

    </TrackingProvider>;
}
