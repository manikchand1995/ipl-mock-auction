import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { ArrowUpRight, Linkedin, Sparkles } from 'lucide-react';
import SupportButton from '@/components/SupportButton';
import './globals.css';

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : 'http://localhost:3000');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'IPL Live Auction Simulator — 2027 Mini Auction & Mega RTM',
  description:
    'Simulate the IPL 2027 Mini Auction with official retained squads, Mega RTM bidding wars, Possible XII grading, and full Season Sim — solo vs AI or live multiplayer with friends.',
  icons: {
    icon: '/logos/ipl.png',
  },
  openGraph: {
    title: 'IPL Live Auction Simulator — Build Your Championship Squad',
    description:
      'Outbid smart AI or friends in real-time rooms with Official IPL 2027 purses, Mega RTM, Possible XII, and full Season Simulation.',
    type: 'website',
    images: ['/logos/ipl.png'],
  },
  twitter: {
    card: 'summary',
    title: 'IPL Live Auction Simulator — 2027 Mini Auction & Mega RTM',
    description:
      'Test your IPL 2027 Mini Auction strategy with real purses, RTM cards, Possible XII, and Season Sim.',
    images: ['/logos/ipl.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-dvh flex-col overflow-x-hidden bg-[#070b14] text-slate-100 antialiased selection:bg-amber-400 selection:text-slate-950">
        <div className="flex-1">{children}</div>
        <footer className="mt-auto border-t border-slate-800/60 bg-slate-950/70 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-3 text-xs text-slate-400 sm:flex-row">
            <div className="flex items-center gap-2 text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-400/80" />
              <span>IPL Live Auction Simulator</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <SupportButton />
              <a
                href="https://www.linkedin.com/in/manikchandparthiban/"
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3.5 py-1.5 transition-all duration-200 hover:border-sky-400/50 hover:bg-slate-900 hover:shadow-[0_0_20px_-6px_rgba(56,189,248,0.4)]"
              >
                <span className="text-slate-400">Built by</span>
                <span className="footer-author-name bg-gradient-to-r from-amber-200 via-amber-400 to-emerald-300 bg-clip-text font-semibold text-transparent">
                  Manikchand Parthiban
                </span>
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-sky-500/15 text-sky-400 transition-colors group-hover:bg-sky-500/25 group-hover:text-sky-300">
                  <Linkedin className="h-2.5 w-2.5" />
                </span>
                <ArrowUpRight className="h-3 w-3 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-300" />
              </a>
            </div>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
