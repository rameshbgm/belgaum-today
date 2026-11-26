'use client';

import { useState, useEffect } from 'react';
import { Twitter, Facebook, Linkedin, Share2, Link2, MessageCircle, CheckCircle } from 'lucide-react';
import { useToast } from '@/components/ui';

interface ShareButtonsProps {
    url: string;
    title: string;
}

export function ShareButtons({ url, title }: ShareButtonsProps) {
    const { showToast } = useToast();
    const [copied, setCopied] = useState(false);
    const [canShare, setCanShare] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => setCanShare('share' in navigator), 0);
        return () => window.clearTimeout(timer);
    }, []);

    const encodedUrl = encodeURIComponent(url);
    const encodedTitle = encodeURIComponent(title);

    const shareLinks = [
        {
            name: 'Twitter',
            icon: Twitter,
            href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
        },
        {
            name: 'Facebook',
            icon: Facebook,
            href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
        },
        {
            name: 'LinkedIn',
            icon: Linkedin,
            href: `https://www.linkedin.com/shareArticle?mini=true&url=${encodedUrl}&title=${encodedTitle}`,
        },
        {
            name: 'WhatsApp',
            icon: MessageCircle,
            href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
        },
    ];

    const copyToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            showToast('Link copied to clipboard!', 'success');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            showToast('Failed to copy link', 'error');
        }
    };

    const handleShare = () => {
        if (navigator.share) {
            navigator.share({
                title: title,
                url: url,
            }).catch(() => { });
        }
    };

    return (
        <div role="group" aria-label="Share this story" className="flex flex-wrap items-center gap-2">

            {shareLinks.map((link) => (
                <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icon-button text-primary"
                    aria-label={`Share on ${link.name}`}
                >
                    <link.icon className="h-5 w-5" aria-hidden="true" />
                </a>
            ))}

            <button
                type="button"
                onClick={copyToClipboard}
                className={`icon-button text-primary ${copied ? 'bg-soft' : ''}`}
                aria-label={copied ? 'Link copied' : 'Copy link'}
            >
                {copied ? <CheckCircle className="h-5 w-5" aria-hidden="true" /> : <Link2 className="h-5 w-5" aria-hidden="true" />}
            </button>

            {canShare && (
                <button
                    type="button"
                    onClick={handleShare}
                    className="icon-button text-primary"
                    aria-label="Share"
                >
                    <Share2 className="h-5 w-5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
