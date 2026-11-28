import type { AiSearchResult, AiStory } from '@/lib/ai-news';
import styles from './ai.module.css';

const publicationDate = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});

export function StoryMetadata({ publisher, date, kind }: Pick<AiSearchResult, 'publisher' | 'date'> & { kind?: AiStory['kind'] }) {
    return <p className={styles.metadata}>
        <strong>{publisher}</strong>
        <time dateTime={date}>{publicationDate.format(new Date(date))}</time>
        {kind === 'Announcement' && <span>{kind}</span>}
    </p>;
}
