import type { AiStory } from '@/lib/ai-news';
import { PublisherLink } from '@/components/articles/PublisherLink';
import styles from './ai.module.css';

const publicationDate = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});

type StoryMetadataProps = Pick<AiStory, 'publisher' | 'date'> & Partial<Pick<AiStory, 'id' | 'kind' | 'source_name' | 'source_url'>>;

export function StoryMetadata({ publisher, date, kind, id, source_name, source_url }: StoryMetadataProps) {
    return <p className={styles.metadata}>
        <strong>{id && source_name && source_url
            ? <PublisherLink article={{ id, source_name, source_url }}>{publisher}</PublisherLink>
            : publisher}</strong>
        <time dateTime={date}>{publicationDate.format(new Date(date))}</time>
        {kind === 'Announcement' && <span>{kind}</span>}
    </p>;
}
