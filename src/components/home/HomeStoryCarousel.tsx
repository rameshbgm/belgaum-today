'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { NewsPhoto } from '@/components/articles/NewsPhoto';
import { PublisherLink } from '@/components/articles/PublisherLink';
import { PublisherMetadata } from '@/components/articles/PublisherMetadata';
import { ArticleViewCount } from '@/components/articles/ArticleViewCount';
import type { Article } from '@/types';

type CoverStory = Pick<Article, 'id' | 'title' | 'featured_image' | 'source_name' | 'source_url' | 'published_at' | 'created_at' | 'view_count'>;

const AUTOPLAY_DELAY_MS = 3000;
const MOTION_QUERY = '(prefers-reduced-motion: no-preference)';

function subscribeToMotionPreference(onChange: () => void) {
    const preference = window.matchMedia(MOTION_QUERY);
    preference.addEventListener('change', onChange);
    return () => preference.removeEventListener('change', onChange);
}

function allowsAutoplay() {
    return window.matchMedia(MOTION_QUERY).matches;
}

export function HomeStoryCarousel({ stories, aiSelected = true }: { stories: CoverStory[]; aiSelected?: boolean }) {
    const [current, setCurrent] = useState(0);
    const [autoplayChoice, setAutoplayChoice] = useState<boolean | null>(null);
    const [hovered, setHovered] = useState(false);
    const motionAllowed = useSyncExternalStore(subscribeToMotionPreference, allowsAutoplay, () => false);
    const slides = stories.slice(0, 5);
    const count = slides.length;
    const autoplay = autoplayChoice ?? motionAllowed;
    const rotating = count > 1 && autoplay && !hovered;

    useEffect(() => {
        if (!rotating) return;
        const timer = window.setInterval(() => {
            if (!document.hidden) setCurrent(index => (index + 1) % count);
        }, AUTOPLAY_DELAY_MS);
        return () => window.clearInterval(timer);
    }, [count, rotating]);

    if (!count) return null;
    const active = current % count;
    const move = (step: number) => {
        setAutoplayChoice(false);
        setCurrent(index => (index + step + count) % count);
    };

    return <div className="home-hero-figure" role="region" aria-roledescription="carousel" aria-label={aiSelected ? 'AI-selected India stories' : 'Recent India stories'}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        onFocus={event => { if (event.target.matches(':focus-visible')) setAutoplayChoice(false); }}
        onKeyDown={event => {
            if (count > 1 && !event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
                event.preventDefault();
                move(event.key === 'ArrowLeft' ? -1 : 1);
            }
        }}>
        {count > 1 && <div className="home-carousel-controls glass-surface" role="group" aria-label="India story controls">
            <button type="button" className="icon-button" aria-label={autoplay ? 'Pause story rotation' : 'Start story rotation'} onClick={() => setAutoplayChoice(!autoplay)}>
                {autoplay ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            </button>
            <button type="button" className="icon-button" aria-label="Previous India story" onClick={() => move(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
            <span aria-hidden="true">{active + 1} / {count}</span>
            <button type="button" className="icon-button" aria-label="Next India story" onClick={() => move(1)}><ChevronRight size={20} aria-hidden="true" /></button>
        </div>}
        <div aria-live={rotating ? 'off' : 'polite'}>
            {slides.map((story, index) => <figure key={story.id} hidden={index !== active} role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${count}`}>
                <PublisherLink article={story} className="home-hero-image" ariaLabel={story.title}><NewsPhoto src={story.featured_image} priority={index === 0} /></PublisherLink>
                <figcaption className="home-lead-copy">
                    <span className="story-category">{aiSelected ? 'AI-selected · India' : 'India'}</span>
                    <h2><PublisherLink article={story}>{story.title}</PublisherLink></h2>
                    <div className="story-metadata"><PublisherMetadata article={story} /><ArticleViewCount count={story.view_count} /></div>
                </figcaption>
            </figure>)}
        </div>
    </div>;
}
