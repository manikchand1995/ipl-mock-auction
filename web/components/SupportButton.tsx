'use client';

import { ArrowUpRight, Check, Coffee, Copy, Sparkles, X } from 'lucide-react';
import { useState } from 'react';

const SUPPORT_URL =
  process.env.NEXT_PUBLIC_SUPPORT_URL || 'https://buymeachai.in/manikchand1995';
const UPI_ID = process.env.NEXT_PUBLIC_UPI_ID || '';
const EVENT_CONTACT_URL =
  process.env.NEXT_PUBLIC_EVENT_CONTACT_URL ||
  'https://www.linkedin.com/in/manikchandparthiban/';

export default function SupportButton({
  label = 'Support / Book Event',
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const handleCopyUpi = async () => {
    if (!UPI_ID) return;
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:border-amber-400/70 hover:bg-amber-500/20 ${className}`}
      >
        <Coffee className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                <Coffee className="h-4 w-4 text-amber-400" />
                Support &amp; Event Hosting
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close support modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs leading-relaxed text-slate-300">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="font-bold text-amber-300 uppercase">
                  Keep Live Servers Free (Dec 16 Wave)
                </div>
                <p className="mt-1 text-slate-300">
                  Enjoyed building your IPL 2027 squad? Every tip helps cover
                  live WebSocket server &amp; hosting costs so solo and
                  multiplayer rooms stay free.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {SUPPORT_URL && (
                    <a
                      href={SUPPORT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-amber-300"
                    >
                      <Coffee className="h-3.5 w-3.5" />
                      <span>Buy Me a Chai (₹49+)</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {UPI_ID && (
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:border-amber-400/60"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copied UPI: {UPI_ID}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-amber-400" />
                          <span>Copy UPI: {UPI_ID}</span>
                        </>
                      )}
                    </button>
                  )}
                  {!SUPPORT_URL && !UPI_ID && (
                    <a
                      href={EVENT_CONTACT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-amber-300"
                    >
                      <Coffee className="h-3.5 w-3.5" />
                      <span>Say Thanks / Support via DM</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4">
                <div className="flex items-center gap-1.5 font-bold text-sky-300 uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  Creators, College Fests &amp; Office Leagues
                </div>
                <p className="mt-1 text-slate-300">
                  Running a YouTube/X livestream mock auction, college fest
                  event, or team-building tournament? Reach out for custom team
                  pools, branded rooms, or sponsorship slots.
                </p>
                <a
                  href={EVENT_CONTACT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25"
                >
                  <span>Book Event / Sponsor Slot</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
