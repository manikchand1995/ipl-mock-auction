'use client';

import { BookOpen, X } from 'lucide-react';
import { useState } from 'react';

export default function RulesButton({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-sm transition hover:border-amber-400/60 hover:text-amber-300 ${className}`}
      >
        <BookOpen className="h-3.5 w-3.5 text-amber-400" />
        <span>Rules &amp; Scoring</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                <BookOpen className="h-4 w-4 text-amber-400" />
                IPL Auction Rules &amp; Grading Guide
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close rules"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5 text-xs leading-relaxed text-slate-300">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <h4 className="font-bold text-amber-300 uppercase">
                  1. Auction Formats
                </h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    <strong className="text-white">Official IPL 2027:</strong>{' '}
                    Each franchise enters with its official IPL 2027 retained
                    squad and remaining purse (0 RTM cards in the mini-auction).
                    You can release players before locking to free up extra purse.
                  </li>
                  <li>
                    <strong className="text-white">Fresh Auction:</strong> All 10
                    franchises start with ₹120 Cr and 0 retained players — every
                    player goes under the hammer.
                  </li>
                  <li>
                    <strong className="text-white">Mega (RTM):</strong> Each
                    franchise starts with ₹120 Cr and may retain up to 6 players
                    (max 5 capped, max 2 uncapped) using official retention
                    slabs; unused slots convert into Right-to-Match (RTM) cards
                    with a one-shot counter-offer during live bidding.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <h4 className="font-bold text-emerald-400 uppercase">
                  2. Squad &amp; Purse Limits
                </h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    <strong className="text-white">Squad Size:</strong> Default
                    18 min – 25 max players (customizable in Room Rules).
                  </li>
                  <li>
                    <strong className="text-white">Overseas Cap:</strong> Max 8
                    overseas players in the squad, and max 4 overseas players in
                    the Playing XI (an overseas Impact Sub is only allowed if
                    fewer than 4 overseas players start in the XI).
                  </li>
                  <li>
                    <strong className="text-white">Purse Reserve Guard:</strong>{' '}
                    ₹30 L is automatically reserved per remaining slot needed to
                    reach Min Squad so no team gets locked out.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <h4 className="font-bold text-sky-300 uppercase">
                  3. Grading, Possible XII &amp; Season Sim
                </h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>
                    <strong className="text-white">Squad Grades (S to C):</strong>{' '}
                    Weighted across Batting depth, Bowling attack, Role Balance
                    (WK + pacers + spinners + ARs), and Home Ground Pitch Fit.
                  </li>
                  <li>
                    <strong className="text-white">Possible XII:</strong> Picks
                    your best balanced XI + specialist Impact Player (
                    <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px] font-bold text-amber-300">
                      IMP
                    </code>
                    ), excluding Captain (
                    <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px] font-bold text-amber-300">
                      C
                    </code>
                    ) and Vice-Captain (
                    <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px] font-bold text-amber-300">
                      VC
                    </code>
                    ) from the sub role.
                  </li>
                  <li>
                    <strong className="text-white">IPL Season Sim:</strong>{' '}
                    Simulates all 90 league matches + 4 playoffs with NRR,
                    Orange/Purple Caps, MVP, and full ball-by-ball scorecards.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
