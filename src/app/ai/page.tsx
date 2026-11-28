import Image from 'next/image';
import localFont from 'next/font/local';
import { ArrowDown, ArrowUpRight, Search } from 'lucide-react';
import type { Metadata } from 'next';
import { AI_TOPICS, getAiBriefing, type AiStory } from '@/lib/ai-news';
import { NewsPhoto } from '@/components/articles/NewsPhoto';
import { PublisherLink } from '@/components/articles/PublisherLink';
import { TrackingProvider } from '@/components/TrackingProvider';
import { AiHeadlines, AiWebSearch } from './AiBriefing';
import { StoryMetadata } from './StoryMetadata';
import styles from './ai.module.css';

export const revalidate = 0;

const coverArt = '/images/ai-news-cover.webp';
const instrumentSerif = localFont({
    src: '../fonts/instrument-serif-latin.woff2',
    variable: '--font-ai-serif',
    display: 'swap',
    weight: '400',
});

export const metadata: Metadata = {
    title: 'AI News',
    description: 'Follow AI news from India and around the world, from model launches and research to business and regulation.',
    alternates: { canonical: '/ai' },
    openGraph: {
        title: 'AI News | Belgaum Today',
        description: 'AI news from India and around the world.',
        url: '/ai',
        type: 'website',
        images: [coverArt],
    },
};

function pickTopStories(stories: AiStory[]): AiStory[] {
    const publishers = new Set<string>();
    const topStories: AiStory[] = [];
    if (stories.length === 0) return topStories;

    const cutoff = Date.parse(stories[0].date) - 3 * 24 * 60 * 60 * 1000;
    for (const story of stories) {
        if (Date.parse(story.date) < cutoff || topStories.length === 4) break;
        if (publishers.has(story.publisher)) continue;
        publishers.add(story.publisher);
        topStories.push(story);
    }
    return topStories;
}

export default async function AiPage() {
    const stories = await getAiBriefing();
    const topStories = pickTopStories(stories);
    const [lead, ...moreTopStories] = topStories;

    return <TrackingProvider category="ai"><div className={`${styles.page} ${instrumentSerif.variable}`}>
        <div className={styles.shell}>
            <header className={styles.masthead} data-enter>
                <h1>AI News</h1>
                <div className={styles.mastheadIntro}>
                    <p>Model releases, research, and AI policy from India and around the world.</p>
                    <nav aria-label="Explore AI news" className={styles.mastheadNav}>
                        <a href="#ai-headlines">Latest headlines <ArrowDown aria-hidden="true" size={16} /></a>
                        <a href="#ai-web-search"><Search aria-hidden="true" size={17} /> Search AI news</a>
                    </nav>
                </div>
            </header>

            <article className={styles.cover} aria-labelledby="ai-lead-title">
                <div className={styles.coverArt} aria-hidden="true">
                    {lead?.featured_image ? <NewsPhoto src={lead.featured_image} priority /> :
                        <Image src={coverArt} fill preload alt="" sizes="(max-width: 850px) 100vw, (max-width: 1390px) 57vw, 748px" />}
                </div>
                <div className={styles.coverCopy}>
                    {lead ? <>
                        <StoryMetadata {...lead} />
                        <PublisherLink article={lead} className={styles.coverStory} ariaLabel={lead.title}>
                            <h2 id="ai-lead-title">{lead.title}</h2>
                            {lead.excerpt && <p className={styles.coverExcerpt}>{lead.excerpt}</p>}
                            <span className={styles.coverLink}>Read the story <ArrowUpRight aria-hidden="true" size={18} /></span>
                        </PublisherLink>
                        {lead.content && lead.content !== lead.excerpt && <details className={styles.storyDetails}>
                            <summary>Detailed summary</summary><p>{lead.content}</p>
                        </details>}
                    </> : <>
                        <h2 id="ai-lead-title">Headlines are temporarily unavailable</h2>
                        <a className={styles.coverLink} href="#ai-web-search">Search AI news <ArrowDown aria-hidden="true" size={18} /></a>
                    </>}
                </div>
            </article>

            {moreTopStories.length > 0 && <section className={styles.topStories} aria-labelledby="ai-top-stories-title">
                <h2 id="ai-top-stories-title">More top stories</h2>
                <ul className={styles.topStoryList}>
                    {moreTopStories.map(story => <li key={story.id}>
                        <article>
                            <StoryMetadata {...story} />
                            <h3><PublisherLink article={story}>{story.title} <ArrowUpRight aria-hidden="true" size={17} /></PublisherLink></h3>
                            {story.excerpt && <p className={styles.excerpt}>{story.excerpt}</p>}
                            {story.content && story.content !== story.excerpt && <details className={styles.storyDetails}>
                                <summary>Detailed summary</summary><p>{story.content}</p>
                            </details>}
                        </article>
                    </li>)}
                </ul>
            </section>}

            <AiHeadlines stories={stories} topics={AI_TOPICS} featuredUrls={topStories.map(story => story.url)} />
        </div>
        <div className={styles.searchBand}>
            <div className={styles.shell}><AiWebSearch /></div>
        </div>
    </div></TrackingProvider>;
}
