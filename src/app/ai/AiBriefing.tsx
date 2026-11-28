'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Search } from 'lucide-react';
import type { AiSearchResult, AiStory, AiTopic } from '@/lib/ai-news';
import { StoryMetadata } from './StoryMetadata';
import { NewsPhoto } from '@/components/articles/NewsPhoto';
import { PublisherLink } from '@/components/articles/PublisherLink';
import styles from './ai.module.css';

const visiblePerPage = 6;

export function AiHeadlines({ stories, topics, featuredUrls }: { stories: AiStory[]; topics: AiTopic[]; featuredUrls: string[] }) {
    const [topic, setTopic] = useState<AiTopic | 'All'>('All');
    const [limit, setLimit] = useState(visiblePerPage);
    const remaining = stories.filter(story => !featuredUrls.includes(story.url));
    const matches = topic === 'All'
        ? remaining.length ? remaining : stories
        : stories.filter(story => story.topics.includes(topic));
    const showingAll = limit >= matches.length;

    return <section id="ai-headlines" aria-labelledby="ai-headlines-title" className={styles.headlines}>
        <h2 id="ai-headlines-title">Latest headlines</h2>
        {stories.length > 0 && <div role="group" aria-label="Filter headlines by topic" className={styles.filters}>
            {(['All', ...topics] as const).map(label => <button key={label} type="button" aria-pressed={topic === label} onClick={() => {
                setTopic(label);
                setLimit(visiblePerPage);
            }}>{label}</button>)}
        </div>}
        <p className={styles.srOnly} role="status">{matches.length} {matches.length === 1 ? 'headline' : 'headlines'}{topic === 'All' ? '' : ` in ${topic}`}</p>
        {matches.length ? <ul key={topic} className={styles.storyList}>
            {matches.slice(0, limit).map(story => <li key={story.id}>
                <article className={styles.story}>
                    <div>
                        <StoryMetadata {...story} />
                        <h3><PublisherLink article={story}>{story.title} <ArrowUpRight aria-hidden="true" size={16} /></PublisherLink></h3>
                        {story.excerpt && <p className={styles.excerpt}>{story.excerpt}</p>}
                        {story.content && story.content !== story.excerpt && <details className={styles.storyDetails}>
                            <summary>Detailed summary</summary><p>{story.content}</p>
                        </details>}
                    </div>
                    {story.featured_image && <PublisherLink article={story} className={styles.storyPhoto} ariaLabel={story.title}>
                        <NewsPhoto src={story.featured_image} />
                    </PublisherLink>}
                </article>
            </li>)}
        </ul> : <p className={styles.empty}>{stories.length
            ? 'No recent headlines match this topic. Try another topic or search the web.'
            : 'Publisher headlines are temporarily unavailable. You can still search the web.'}</p>}
        {matches.length > visiblePerPage && <button type="button" className={styles.more} onClick={() => {
            setLimit(showingAll ? visiblePerPage : limit + visiblePerPage);
        }}>
            {showingAll ? <>Show fewer headlines <ArrowUp aria-hidden="true" size={16} /></>
                : <>Show more headlines <ArrowDown aria-hidden="true" size={16} /></>}
        </button>}
    </section>;
}

const suggestedSearches = ['Model releases', 'AI policy in India', 'AI chips'];
type SearchState =
    | { kind: 'idle' }
    | { kind: 'loading'; query: string }
    | { kind: 'results'; query: string; items: AiSearchResult[] }
    | { kind: 'error'; query: string; message: string };

export function AiWebSearch() {
    const [input, setInput] = useState('');
    const [state, setState] = useState<SearchState>({ kind: 'idle' });
    const loading = state.kind === 'loading';

    async function search(value: string) {
        if (loading) return;
        const query = value.trim().replace(/\s+/g, ' ');
        if (query.length < 2) {
            setState({ kind: 'error', query, message: 'Enter at least two characters to search.' });
            return;
        }
        setInput(query);
        setState({ kind: 'loading', query });

        try {
            const params = new URLSearchParams({ q: query });
            const response = await fetch(`/api/ai-search?${params}`);
            const body = await response.json() as { items?: AiSearchResult[]; error?: string };
            if (!response.ok || !Array.isArray(body.items)) throw new Error(body.error || 'Web search failed. Try again in a moment.');
            setState({ kind: 'results', query, items: body.items });
        } catch (error) {
            const message = error instanceof Error && error.message.startsWith('Web search')
                ? error.message
                : 'Web search is temporarily unavailable. Try again or open Bing News.';
            setState({ kind: 'error', query, message });
        }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        void search(input);
    }

    return <section id="ai-web-search" aria-labelledby="ai-search-title" className={styles.searchPanel}>
        <div className={styles.searchHeading}>
            <h2 id="ai-search-title">Find a story</h2>
            <p>Search AI news across the web.</p>
        </div>
        <div className={styles.searchControls}>
            <form role="search" aria-labelledby="ai-search-title" action="https://www.bing.com/news/search" method="get" onSubmit={submit}>
                <label htmlFor="ai-search-query">AI topic</label>
                <div className={styles.searchField}>
                    <input id="ai-search-query" type="search" name="q" value={input} onChange={event => setInput(event.target.value)}
                        placeholder="e.g. model releases" required minLength={2} maxLength={100} />
                    <button type="submit" disabled={loading}><Search aria-hidden="true" size={18} /> Search</button>
                </div>
            </form>
            <div className={styles.suggestions} role="group" aria-label="Suggested searches">
                {suggestedSearches.map(suggestion => <button key={suggestion} type="button" disabled={loading}
                    onClick={() => void search(suggestion)}>{suggestion}</button>)}
            </div>
            <p className={styles.searchProvider}>
                <a href={`https://www.bing.com/news/search?${new URLSearchParams({ q: `artificial intelligence ${state.kind === 'idle' ? '' : state.query}`.trim() })}`}>
                    {state.kind === 'error' ? 'Open Bing News' : 'Powered by Bing News'} <ArrowUpRight aria-hidden="true" size={13} />
                </a>
            </p>
        </div>
        <div role="status" className={styles.searchStatus}>
            {state.kind === 'loading' && <p>Searching for {state.query}…</p>}
            {state.kind === 'error' && <p>{state.message}</p>}
            {state.kind === 'results' && <p>{state.items.length
                ? `${state.items.length} ${state.items.length === 1 ? 'result' : 'results'} for “${state.query}”`
                : `No results for “${state.query}”. Try a broader topic.`}</p>}
        </div>
        {state.kind === 'results' && state.items.length > 0 && <ul className={styles.searchResults}>
            {state.items.map(result => <li key={result.url}>
                <a href={result.url}>{result.title} <ArrowUpRight aria-hidden="true" size={14} /></a>
                <StoryMetadata publisher={result.publisher} date={result.date} />
            </li>)}
        </ul>}
    </section>;
}
