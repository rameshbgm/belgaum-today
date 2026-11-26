"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Menu, X, Search, Rss, LogIn, BookOpen, Info } from 'lucide-react';
import { CATEGORY_META, TOP_LEVEL_CATEGORIES } from '@/types';
import { AI_NEWS_ENABLED } from '@/lib/features';
import { BrandLogo } from './BrandLogo';

export function Header() {
    const pathname = usePathname();
    const [menuOpen, setMenuOpen] = useState(false);
    const header = useRef<HTMLElement>(null);
    const menuButton = useRef<HTMLButtonElement>(null);
    const categories = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const strip = categories.current;
        const current = strip?.querySelector('[aria-current="page"]');
        if (!strip || !current) return;

        const viewport = strip.getBoundingClientRect();
        const tab = current.getBoundingClientRect();
        if (tab.left < viewport.left || tab.right > viewport.right) {
            strip.scrollLeft += tab.left - viewport.left - (viewport.width - tab.width) / 2;
        }
    }, [pathname]);

    useEffect(() => {
        const close = (event: PointerEvent) => { if (header.current && !header.current.contains(event.target as Node)) setMenuOpen(false); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && menuButton.current?.getAttribute('aria-expanded') === 'true') { setMenuOpen(false); menuButton.current?.focus(); } };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
    }, []);
    return <header ref={header} className="site-header">
        <div className="site-bar glass-surface">
            <div className="container header-inner">
                <Link href="/" className="wordmark" onClick={() => setMenuOpen(false)}><BrandLogo /></Link>
                <div className="header-tools">
                    <form action="/search" role="search" className="header-search">
                        <Search size={17} aria-hidden="true" /><input type="search" name="q" aria-label="Search news" placeholder="Search news or publishers" maxLength={200} />
                    </form>
                    <Link href="/search" className="icon-button mobile-search" aria-label="Search news"><Search size={23} /></Link>
                    <button ref={menuButton} type="button" className="icon-button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="site-menu">{menuOpen ? <X size={25} /> : <Menu size={25} />}</button>
                </div>
            </div>
            <nav className="category-nav" aria-label="News categories"><div ref={categories} className="container category-links">
                <Link href="/" aria-current={pathname === '/' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>Home</Link>
                {TOP_LEVEL_CATEGORIES.map(category => <Link key={category} href={`/${category}`} aria-current={pathname === `/${category}` ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{CATEGORY_META[category].name}</Link>)}
            </div></nav>
        </div>
        {menuOpen && <div id="site-menu" className="site-menu glass-surface">
            <nav aria-label="Explore news"><Link href="/" onClick={() => setMenuOpen(false)}>Home</Link>{TOP_LEVEL_CATEGORIES.map(category => <Link key={category} href={`/${category}`} onClick={() => setMenuOpen(false)}>{CATEGORY_META[category].name}</Link>)}</nav>
            <nav className="menu-secondary" aria-label="More from Belgaum Today">
                <Link href="/briefing" onClick={() => setMenuOpen(false)}><BookOpen size={17} /> Today&rsquo;s briefing</Link>
                <Link href="/blog" onClick={() => setMenuOpen(false)}><BookOpen size={17} /> Blog</Link>
                <Link href="/about" onClick={() => setMenuOpen(false)}><Info size={17} /> About</Link>
                <Link href="/feed.xml"><Rss size={17} /> RSS feed</Link>
                <Link href="/admin/login" onClick={() => setMenuOpen(false)}><LogIn size={17} /> Editorial desk</Link>
                {AI_NEWS_ENABLED && <Link href="/ai-news" onClick={() => setMenuOpen(false)}>AI News</Link>}
            </nav>
        </div>}
    </header>;
}
