'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui';

export function DiscoveryActions({ configured }: { configured: boolean }) {
    const router = useRouter();
    const [running, setRunning] = useState<'discover' | 'rss' | null>(null);
    const [message, setMessage] = useState('');

    async function run(action: 'discover' | 'rss') {
        if (running) return;
        setRunning(action);
        setMessage(action === 'discover' ? 'Searching the web and checking publisher pages…' : 'Fetching AI news feeds…');
        try {
            const response = await fetch('/api/admin/ai-news', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'The import failed.');
            const result = data.result;
            setMessage(action === 'discover'
                ? `${result.saved} new drafts saved from ${result.verified} verified articles and ${result.citations} citations.`
                : `${result.newArticles} stories imported from ${result.feedsProcessed} feeds. ${result.errors} errors.`);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'The import failed.');
        } finally {
            setRunning(null);
            router.refresh();
        }
    }

    return <>
        <div className="flex flex-wrap gap-3">
            <Button mutation disabled={!configured || Boolean(running)} onClick={() => void run('discover')}>Discover AI news</Button>
            <Button mutation variant="outline" disabled={Boolean(running)} onClick={() => void run('rss')}>Fetch AI feeds</Button>
        </div>
        <p role="status" className="text-sm text-muted">{message}</p>
    </>;
}
