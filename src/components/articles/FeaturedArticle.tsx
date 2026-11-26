'use client';

import Image from 'next/image';
import { PublisherLink } from './PublisherLink';
import { Eye, Clock, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui';
import { Article, CATEGORY_META } from '@/types';
import { formatRelativeTime, stripHtml, truncate, formatNumber } from '@/lib/utils';
import { NewsFallbackImage } from './NewsFallbackImage';

interface FeaturedArticleProps {
    article: Article;
}

export function FeaturedArticle({ article }: FeaturedArticleProps) {
    const categoryMeta = CATEGORY_META[article.category];

    return (
        <article className="group relative bg-gradient-to-br from-[#101C31] to-[#223453] rounded-2xl overflow-hidden">
            {/* Background Image */}
            <div className="absolute inset-0">
                {article.featured_image ? (
                    <Image
                        src={article.featured_image}
                        alt={article.title}
                        fill
                        className="object-cover opacity-50 transition-transform duration-700 group-hover:scale-105"
                        priority
                        sizes="100vw"
                    />
                ) : (
                    <div className="w-full h-full opacity-40">
                        <NewsFallbackImage seed={article.id} />
                    </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#120F0B] via-[#120F0B]/70 to-transparent" />
            </div>

            {/* Content */}
            <div className="relative z-10 p-6 md:p-10 min-h-[400px] md:min-h-[500px] flex flex-col justify-end">
                {/* Badges */}
                <div className="flex items-center gap-2 mb-4">
                    <Badge variant="custom" color="var(--primary)" size="md">
                        Featured
                    </Badge>
                    <Badge variant="custom" color={categoryMeta.color} size="md">
                        {categoryMeta.name}
                    </Badge>
                    {article.ai_generated && (
                        <Badge variant="info" size="md">
                            AI Enhanced ✨
                        </Badge>
                    )}
                </div>

                {/* Title */}
                <PublisherLink article={article}>
                    <h2 className="font-display text-2xl md:text-4xl font-bold text-white mb-4 leading-tight group-hover:text-[#D8E0FF] transition-colors">
                        {article.title}
                    </h2>
                </PublisherLink>

                {/* Excerpt */}
                <p className="text-gray-300 text-lg mb-6 max-w-2xl line-clamp-3">
                    {truncate(stripHtml(article.excerpt || ''), 300)}
                </p>

                {/* Meta & CTA */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 text-sm text-gray-400">
                        <span className="font-medium text-white">{article.source_name}</span>
                        <span className="flex items-center gap-1">
                            <Clock className="w-4 h-4" />
                            {formatRelativeTime(article.published_at || article.created_at)}
                        </span>
                        <span className="flex items-center gap-1">
                            <Eye className="w-4 h-4" />
                            {formatNumber(article.view_count)} views
                        </span>
                    </div>

                    <PublisherLink article={article}
                        className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-all group/btn"
                    >
                        Read at {article.source_name}
                        <ArrowRight className="w-4 h-4 transition-transform group-hover/btn:translate-x-1" />
                    </PublisherLink>
                </div>
            </div>
        </article>
    );
}
