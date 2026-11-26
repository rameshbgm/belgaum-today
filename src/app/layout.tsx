import type { Metadata } from "next";
import "./globals.css";
import { Footer } from "@/components/layout";
import { SiteChrome } from '@/components/layout/SiteChrome';
import { ToastProvider } from "@/components/ui";
import { AdScripts } from "@/components/AdScripts";
import { SITE_URL } from '@/lib/site-url';
import localFont from 'next/font/local';
import { PreviewProvider } from '@/components/PreviewProvider';
import { isReadOnlyPreview } from '@/lib/preview';

const sora = localFont({ src: './fonts/sora-latin-variable.woff2', variable: '--font-sora', weight: '400 800', display: 'swap' });
const source = localFont({ src: './fonts/source-sans-3-latin-variable.woff2', variable: '--font-source', weight: '400 700', display: 'swap' });

export const metadata: Metadata = {
  title: {
    default: "Belagavi News Today | India, Technology & Sports | Belgaum Today",
    template: "%s | Belgaum Today",
  },
  description: "Latest Belagavi and India headlines from Indian publisher RSS feeds, with technology, sports, business and source-linked AI story timelines.",
  keywords: [
    "Belgaum", "Belagavi", "Belgaum news", "Belagavi news", "Belgaum Today",
    "Karnataka news", "India news", "local news", "breaking news",
    "Belgaum news today", "business news", "technology news",
    "sports news", "entertainment news", "north Karnataka news",
  ],
  authors: [{ name: "Belgaum Today" }],
  creator: "Belgaum Today",
  publisher: "Belgaum Today",
  category: "News",
  metadataBase: new URL(SITE_URL),
  alternates: {
    types: { 'application/rss+xml': '/feed.xml' },
  },
  openGraph: {
    title: "Belagavi News Today | Belgaum Today",
    description: "Belagavi and India headlines from Indian publishers, plus source-linked story timelines.",
    url: "/",
    siteName: "Belgaum Today",
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Belagavi News Today | Belgaum Today",
    description: "Belagavi and India headlines from Indian publishers, plus source-linked story timelines.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const preview = isReadOnlyPreview();

  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${sora.variable} ${source.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <PreviewProvider enabled={preview}>
        <ToastProvider>
          <a href="#main-content" className="skip-link">
            Skip to main content
          </a>
          <SiteChrome footer={<Footer />} advertisements={!preview ? <AdScripts /> : null}>
            {children}
          </SiteChrome>
        </ToastProvider>
        </PreviewProvider>
      </body>
    </html>
  );
}
