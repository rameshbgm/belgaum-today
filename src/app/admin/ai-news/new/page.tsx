'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

function localDateTimeValue(date: Date): string {
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function NewAiArticlePage() {
    const router = useRouter();
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        const form = new FormData(event.currentTarget);
        const localDate = String(form.get('published_at') || '');
        try {
            const response = await fetch('/api/admin/articles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    manual_ai: true,
                    category: 'ai',
                    title: form.get('title'),
                    excerpt: form.get('excerpt'),
                    content: form.get('content'),
                    featured_image: form.get('featured_image') || null,
                    source_name: form.get('source_name'),
                    source_url: form.get('source_url'),
                    published_at: localDate ? new Date(localDate).toISOString() : '',
                    status: form.get('status'),
                }),
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.error || 'Could not save this article.');
            router.push(`/admin/articles/${result.data.id}/edit`);
            router.refresh();
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'Could not save this article.');
            setSaving(false);
        }
    }

    return <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
                <p className="text-sm text-muted"><Link href="/admin/ai-news" className="underline">AI News</Link> / New article</p>
                <h1 className="mt-1 text-2xl font-bold">Add an AI article</h1>
                <p className="mt-2 text-muted">Save a publisher-sourced AI story with its original link and publication details.</p>
            </div>
        </header>

        <form onSubmit={save} aria-labelledby="ai-article-form-heading" className="space-y-6 rounded-xl border border-hairline bg-surface p-5 sm:p-7">
            <h2 id="ai-article-form-heading" className="sr-only">AI article details</h2>
            <div className="space-y-2">
                <label className="block font-medium" htmlFor="title">Headline <span aria-hidden="true">*</span></label>
                <input id="title" name="title" required maxLength={255} className="w-full rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
            </div>
            <div className="space-y-2">
                <label className="block font-medium" htmlFor="excerpt">Description <span aria-hidden="true">*</span></label>
                <p id="excerpt-help" className="text-sm text-muted">A short overview shown in article lists (480 characters maximum).</p>
                <textarea id="excerpt" name="excerpt" required maxLength={480} rows={3} aria-describedby="excerpt-help" className="w-full resize-y rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
            </div>
            <div className="space-y-2">
                <label className="block font-medium" htmlFor="content">Detailed summary <span aria-hidden="true">*</span></label>
                <p id="content-help" className="text-sm text-muted">Include the key facts and context. The article page links readers to the publisher’s report.</p>
                <textarea id="content" name="content" required minLength={40} rows={9} aria-describedby="content-help" className="w-full resize-y rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
            </div>
            <fieldset className="grid gap-5 sm:grid-cols-2">
                <legend className="mb-3 font-semibold">Publisher details</legend>
                <div className="space-y-2">
                    <label className="block font-medium" htmlFor="source_name">Publisher name <span aria-hidden="true">*</span></label>
                    <input id="source_name" name="source_name" required maxLength={150} className="w-full rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
                </div>
                <div className="space-y-2">
                    <label className="block font-medium" htmlFor="published_at">Publication date and time <span aria-hidden="true">*</span></label>
                    <input id="published_at" name="published_at" type="datetime-local" required defaultValue={localDateTimeValue(new Date())} className="w-full rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <label className="block font-medium" htmlFor="source_url">Original article URL <span aria-hidden="true">*</span></label>
                    <p id="source-url-help" className="text-sm text-muted">Use the publisher’s direct HTTPS article page.</p>
                    <input id="source_url" name="source_url" type="url" inputMode="url" autoCapitalize="none" spellCheck={false} required aria-describedby="source-url-help" placeholder="https://publisher.com/article" className="w-full rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <label className="block font-medium" htmlFor="featured_image">Image URL</label>
                    <p id="image-help" className="text-sm text-muted">Optional. Use an image published with this story, if available.</p>
                    <input id="featured_image" name="featured_image" type="url" inputMode="url" autoCapitalize="none" spellCheck={false} aria-describedby="image-help" placeholder="https://publisher.com/images/story.jpg" className="w-full rounded-md border border-hairline bg-background px-3 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2" />
                </div>
            </fieldset>
            <fieldset className="space-y-3">
                <legend className="mb-2 font-semibold">Publishing status</legend>
                <label className="flex min-h-11 items-center gap-3"><input type="radio" name="status" value="draft" defaultChecked className="size-4 accent-primary" /> Save as draft</label>
                <label className="flex min-h-11 items-center gap-3"><input type="radio" name="status" value="published" className="size-4 accent-primary" /> Publish now</label>
            </fieldset>
            {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <div className="flex flex-wrap gap-3 border-t border-hairline pt-5">
                <button type="submit" disabled={saving} className="min-h-11 rounded-md bg-primary px-5 font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save AI article'}</button>
                <Link href="/admin/ai-news" className="inline-flex min-h-11 items-center rounded-md border border-hairline px-5 font-medium">Cancel</Link>
            </div>
        </form>
    </div>;
}
