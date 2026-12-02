'use client';

import { Pencil, Play, RotateCcw, Share2, Sparkles, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { formatINR, PLAYING_ROLE_LABELS } from '@shared/rules';
import { PublicRoomState } from '@shared/types';
import { shareOrDownloadSquadCard } from '@/lib/shareSquadCard';
import PlayerStatsModal from './PlayerStatsModal';
import SeasonCenter from './SeasonCenter';
import SupportButton from './SupportButton';
import TeamLogo from './TeamLogo';

interface PostAuctionViewProps {
  state: PublicRoomState;
  playerToken: string;
  onSimulateSeason: () => void;
  onSetLeadership?: (
    captainId: string | null,
    viceCaptainId: string | null,
    wicketkeeperId?: string | null
  ) => void;
  onSetCustomLineup?: (xiIds: string[], impactId: string | null) => void;
  onPlayAgain: () => void;
}

export default function PostAuctionView({
  state,
  playerToken,
  onSimulateSeason,
  onSetLeadership,
  onSetCustomLineup,
  onPlayAgain,
}: PostAuctionViewProps) {
  const myTeam = Object.values(state.teams).find(
    (t) => t.playerToken === playerToken
  );
  const [selectedTeamId, setSelectedTeamId] = useState(
    myTeam?.franchise.id || 'csk'
  );
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [lineupModalOpen, setLineupModalOpen] = useState(false);
  const [draftXI, setDraftXI] = useState<string[]>([]);
  const [draftImpact, setDraftImpact] = useState<string | null>(null);
  const [draftCap, setDraftCap] = useState<string | null>(null);
  const [draftVc, setDraftVc] = useState<string | null>(null);
  const [draftWk, setDraftWk] = useState<string | null>(null);
  const [swapPickId, setSwapPickId] = useState<string | null>(null);
  const [lineupError, setLineupError] = useState<string | null>(null);

  const grades = state.grades || {};
  const rankedTeams = Object.values(state.teams).sort(
    (a, b) =>
      (grades[b.franchise.id]?.overallScore ?? 0) -
      (grades[a.franchise.id]?.overallScore ?? 0)
  );

  const activeTeam = state.teams[selectedTeamId];
  const activeGrade = grades[selectedTeamId];
  const isMyActiveTeam = Boolean(
    activeTeam && activeTeam.playerToken === playerToken
  );
  const captainId = activeTeam?.captainId ?? activeGrade?.captainId ?? null;
  const viceCaptainId =
    activeTeam?.viceCaptainId ?? activeGrade?.viceCaptainId ?? null;
  const wicketkeeperId =
    activeTeam?.wicketkeeperId ?? activeGrade?.wicketkeeperId ?? null;
  const captainPlayer = activeTeam?.squad.find(
    (s) => s.player.id === captainId
  )?.player;
  const viceCaptainPlayer = activeTeam?.squad.find(
    (s) => s.player.id === viceCaptainId
  )?.player;
  const wkPlayer = activeTeam?.squad.find(
    (s) => s.player.id === wicketkeeperId
  )?.player;

  const [shareStatus, setShareStatus] = useState<'idle' | 'saved'>('idle');

  const handleShareCard = async () => {
    if (!activeTeam || !activeGrade) return;
    await shareOrDownloadSquadCard({
      team: activeTeam,
      grade: activeGrade,
      seasonResult: state.seasonResult,
      captainId,
      viceCaptainId,
      wicketkeeperId,
    });
    setShareStatus('saved');
    setTimeout(() => setShareStatus('idle'), 2500);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 md:flex-row md:items-center">
        <div>
          <span className="text-xs font-bold tracking-widest text-emerald-400 uppercase">
            Auction Complete
          </span>
          <h1 className="mt-1 text-2xl font-black text-white">
            Final Squads, Playing XI & Automated Grades
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SupportButton label="Buy Me a Chai" />
          <button
            onClick={onSimulateSeason}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110"
          >
            <Play className="h-4 w-4 fill-current" />
            {state.seasonResult ? 'Re-Simulate Season' : 'Simulate IPL Season'}
          </button>
          <button
            onClick={onPlayAgain}
            className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
          >
            <RotateCcw className="h-4 w-4" />
            New Auction
          </button>
        </div>
      </div>

      {/* Leaderboard Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {rankedTeams.map((team, idx) => {
          const g = grades[team.franchise.id];
          const isSelected = team.franchise.id === selectedTeamId;
          return (
            <button
              key={team.franchise.id}
              onClick={() => setSelectedTeamId(team.franchise.id)}
              className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                isSelected
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TeamLogo teamId={team.franchise.id} size={28} />
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">#{idx + 1} Rank</div>
                  <div className="font-bold text-white">
                    {team.franchise.shortName}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {team.squad.length} players •{' '}
                    <span className="whitespace-nowrap">
                      {formatINR(team.remainingPurseLakhs)} left
                    </span>
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-xl font-black text-amber-400">
                  {g?.grade ?? '-'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {g?.overallScore ?? 0}/100
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {activeTeam && activeGrade && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Playing XI + Impact Player */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                <TeamLogo teamId={activeTeam.franchise.id} size={26} />
                {activeTeam.franchise.name} — Possible XII
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleShareCard}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-bold text-sky-300 transition hover:bg-sky-500/25"
                >
                  <Share2 className="h-3 w-3" />
                  {shareStatus === 'saved' ? 'Card Ready!' : 'Share Card'}
                </button>
                {isMyActiveTeam && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftXI(activeGrade.playingXI.map((x) => x.player.id));
                      setDraftImpact(activeGrade.impactPlayer?.player.id ?? null);
                      setDraftCap(captainId);
                      setDraftVc(viceCaptainId);
                      setDraftWk(wicketkeeperId);
                      setSwapPickId(null);
                      setLineupError(null);
                      setLineupModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
                  >
                    <Pencil className="h-3 w-3 text-amber-400" />
                    Edit Lineup
                  </button>
                )}
                <span className="rounded-lg bg-slate-800 px-3 py-1 text-xs font-bold text-amber-300">
                  Grade {activeGrade.grade} ({activeGrade.overallScore}/100)
                </span>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {activeGrade.playingXI.map((item, idx) => {
                const isC = item.player.id === captainId;
                const isVC = item.player.id === viceCaptainId;
                const isWK = item.player.id === wicketkeeperId;
                const isRetained = item.acquiredVia === 'RETENTION';
                return (
                <div
                  key={item.player.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-slate-500">
                      {idx + 1}.
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPlayerId(item.player.id)}
                          className="text-left font-semibold text-white transition hover:text-amber-300 hover:underline"
                        >
                          {item.player.name}{' '}
                          {item.player.isOverseas && (
                            <span className="text-sky-400">✈️</span>
                          )}
                        </button>
                        {isC && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                            C
                          </span>
                        )}
                        {isVC && (
                          <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                            VC
                          </span>
                        )}
                        {isWK && (
                          <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                            WK
                          </span>
                        )}
                        {isRetained && (
                          <span
                            title="Retained Player"
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-amber-300/90 uppercase"
                          >
                            RET
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.player.playingRole
                          ? PLAYING_ROLE_LABELS[item.player.playingRole]
                          : item.player.role}{' '}
                        • OVR {item.player.ratings.overall}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 whitespace-nowrap font-mono text-amber-300">
                      {formatINR(item.priceLakhs)}
                    </span>
                  </div>
                </div>
                );
              })}
              {activeGrade.impactPlayer && (() => {
                const imp = activeGrade.impactPlayer;
                const isRetained = imp.acquiredVia === 'RETENTION';
                return (
                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sky-400">12.</span>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedPlayerId(imp.player.id)}
                            className="text-left font-semibold text-white transition hover:text-amber-300 hover:underline"
                          >
                            {imp.player.name}{' '}
                            {imp.player.isOverseas && (
                              <span className="text-sky-400">✈️</span>
                            )}
                          </button>
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                            IMP
                          </span>
                          {isRetained && (
                            <span
                              title="Retained Player"
                              className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-amber-300/90 uppercase"
                            >
                              RET
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {imp.player.playingRole
                            ? PLAYING_ROLE_LABELS[imp.player.playingRole]
                            : imp.player.role}{' '}
                          • OVR {imp.player.ratings.overall}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-mono text-amber-300">
                      {formatINR(imp.priceLakhs)}
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Full Bench / Reserves */}
            {(() => {
              const xiIds = new Set(activeGrade.playingXI.map((x) => x.player.id));
              const impactId = activeGrade.impactPlayer?.player.id;
              const bench = activeTeam.squad.filter(
                (item) => !xiIds.has(item.player.id) && item.player.id !== impactId
              );
              return (
                <div className="border-t border-slate-800 pt-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                      Bench &amp; Reserves ({bench.length}) • Total Squad ({activeTeam.squad.length})
                    </h3>
                  </div>
                  {bench.length === 0 ? (
                    <p className="text-xs text-slate-500">No reserve players.</p>
                  ) : (
                    <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {bench.map((item) => {
                        const isRetained = item.acquiredVia === 'RETENTION';
                        return (
                        <div
                          key={item.player.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/40 px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedPlayerId(item.player.id)}
                                className="text-left font-medium text-slate-200 transition hover:text-amber-300 hover:underline"
                              >
                                {item.player.name}{' '}
                                {item.player.isOverseas && (
                                  <span className="text-sky-400">✈️</span>
                                )}
                              </button>
                              {isRetained && (
                                <span
                                  title="Retained Player"
                                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-amber-300/90 uppercase"
                                >
                                  RET
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {item.player.role} • OVR {item.player.ratings.overall}
                              {item.acquiredVia === 'RTM' ? ' • RTM' : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="shrink-0 whitespace-nowrap font-mono text-emerald-400">
                              {formatINR(item.priceLakhs)}
                            </span>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Ratings & Highlights */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold tracking-wider text-slate-300 uppercase">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              Squad Breakdown
            </h3>

            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-300">
                🏟️ <strong className="text-white">{activeTeam.franchise.homeGround.stadium}</strong>{' '}
                <span className="text-sky-300">
                  ({activeTeam.franchise.homeGround.pitchLabel} • Par {activeTeam.franchise.homeGround.parScore})
                </span>
              </div>
              {[
                { label: 'Batting Power', val: activeGrade.battingScore },
                { label: 'Bowling Attack', val: activeGrade.bowlingScore },
                { label: 'Squad Balance', val: activeGrade.balanceScore },
                { label: 'Home Ground Fit', val: activeGrade.homeAdvantageScore },
              ].map((m) => (
                <div key={m.label}>
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>{m.label}</span>
                    <span className="font-bold text-white">{m.val}/100</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-400"
                      style={{ width: `${m.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {activeGrade.strengths.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="font-bold text-emerald-400">Strengths</div>
                {activeGrade.strengths.map((s) => (
                  <div key={s} className="text-slate-300">
                    • {s}
                  </div>
                ))}
              </div>
            )}

            {activeGrade.weaknesses.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="font-bold text-rose-400">Gaps</div>
                {activeGrade.weaknesses.map((w) => (
                  <div key={w} className="text-slate-300">
                    • {w}
                  </div>
                ))}
              </div>
            )}

            {activeGrade.bestValueBuy && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                <div className="flex items-center gap-1 font-bold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" /> Best Value Buy
                </div>
                <div className="mt-1 text-white">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPlayerId(activeGrade.bestValueBuy!.player.id)
                    }
                    className="font-semibold transition hover:text-amber-300 hover:underline"
                  >
                    {activeGrade.bestValueBuy.player.name}
                  </button>{' '}
                  — {formatINR(activeGrade.bestValueBuy.priceLakhs)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Simulated IPL Season & Playoffs */}
      {state.seasonResult && (
        <SeasonCenter
          season={state.seasonResult}
          teams={state.teams}
          onSelectPlayer={setSelectedPlayerId}
        />
      )}

      {/* Player Stats Modal */}
      <PlayerStatsModal
        playerId={selectedPlayerId}
        state={state}
        onClose={() => setSelectedPlayerId(null)}
      />

      {/* Edit Lineup Modal */}
      {lineupModalOpen && activeTeam && (() => {
        const squadMap = new Map(
          activeTeam.squad.map((s) => [s.player.id, s])
        );
        const xiSet = new Set(draftXI);
        const benchSquad = activeTeam.squad.filter(
          (s) => !xiSet.has(s.player.id) && s.player.id !== draftImpact
        );
        const swapPickName = swapPickId
          ? squadMap.get(swapPickId)?.player.name
          : null;

        const handleSwapTap = (targetId: string) => {
          setLineupError(null);
          if (!swapPickId) {
            setSwapPickId(targetId);
            return;
          }
          if (swapPickId === targetId) {
            setSwapPickId(null);
            return;
          }
          const aIdx = draftXI.indexOf(swapPickId);
          const bIdx = draftXI.indexOf(targetId);
          const aImp = draftImpact === swapPickId;
          const bImp = draftImpact === targetId;

          if (aIdx !== -1 && bIdx !== -1) {
            setDraftXI((prev) => {
              const copy = [...prev];
              copy[aIdx] = targetId;
              copy[bIdx] = swapPickId;
              return copy;
            });
          } else if (aIdx !== -1 && bImp) {
            setDraftXI((prev) => {
              const copy = [...prev];
              copy[aIdx] = targetId;
              return copy;
            });
            setDraftImpact(swapPickId);
          } else if (bIdx !== -1 && aImp) {
            setDraftXI((prev) => {
              const copy = [...prev];
              copy[bIdx] = swapPickId;
              return copy;
            });
            setDraftImpact(targetId);
          } else if (aIdx !== -1) {
            setDraftXI((prev) => {
              const copy = [...prev];
              copy[aIdx] = targetId;
              return copy;
            });
          } else if (bIdx !== -1) {
            setDraftXI((prev) => {
              const copy = [...prev];
              copy[bIdx] = swapPickId;
              return copy;
            });
          } else if (aImp) {
            setDraftImpact(targetId);
          } else if (bImp) {
            setDraftImpact(swapPickId);
          }
          setSwapPickId(null);
        };

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="text-base font-bold text-white">
                Edit {activeTeam.franchise.shortName} Playing XII &amp; Roles
              </h3>
              <button
                type="button"
                aria-label="Close lineup editor"
                onClick={() => setLineupModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-800 bg-slate-950/60 px-5 py-2.5 text-xs">
              {swapPickName ? (
                <div className="flex items-center justify-between gap-2 text-amber-300">
                  <span>
                    Selected <strong>{swapPickName}</strong> — tap any player in
                    Playing XII, IMP, or Bench to swap.
                  </span>
                  <button
                    type="button"
                    onClick={() => setSwapPickId(null)}
                    className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <span className="text-slate-400">
                  Tap any 2 players across Playing XI, Impact Sub, or Bench to
                  swap batting order or bring in bench players.
                </span>
              )}
            </div>

            <div className="grid flex-1 gap-4 overflow-y-auto p-5 text-xs md:grid-cols-5">
              <div className="space-y-1.5 md:col-span-3">
                <div className="mb-1 font-bold tracking-wider text-slate-400 uppercase">
                  Playing XI &amp; Impact Sub
                </div>
                {draftXI.map((pid, idx) => {
                  const s = squadMap.get(pid);
                  if (!s) return null;
                  const isPicked = swapPickId === pid;
                  return (
                    <div
                      key={`slot-${pid}`}
                      onClick={() => handleSwapTap(pid)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSwapTap(pid);
                        }
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                        isPicked
                          ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50'
                          : swapPickId
                            ? 'border-slate-700 bg-slate-950/60 hover:border-amber-400/60'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-5 shrink-0 font-mono font-bold text-slate-400">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">
                            {s.player.name}
                            {s.player.isOverseas && (
                              <span className="ml-1 text-[10px] text-sky-400">
                                ✈️
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {s.player.playingRole
                              ? PLAYING_ROLE_LABELS[s.player.playingRole]
                              : s.player.role}{' '}
                            • OVR {s.player.ratings.overall}
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex shrink-0 gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setDraftCap(pid);
                            if (draftVc === pid) setDraftVc(null);
                          }}
                          className={`rounded px-2 py-1 text-[10px] font-bold ${
                            draftCap === pid
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          C
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDraftVc(pid);
                            if (draftCap === pid) setDraftCap(null);
                          }}
                          className={`rounded px-2 py-1 text-[10px] font-bold ${
                            draftVc === pid
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          VC
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftWk(pid)}
                          className={`rounded px-2 py-1 text-[10px] font-bold ${
                            draftWk === pid
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          WK
                        </button>
                      </div>
                    </div>
                  );
                })}

                {(() => {
                  const imp = draftImpact ? squadMap.get(draftImpact) : null;
                  const isPicked = Boolean(draftImpact && swapPickId === draftImpact);
                  return (
                    <div
                      onClick={() => {
                        if (draftImpact) handleSwapTap(draftImpact);
                      }}
                      className={`mt-2 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                        draftImpact ? 'cursor-pointer' : ''
                      } ${
                        isPicked
                          ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50'
                          : 'border-sky-500/35 bg-sky-950/25 hover:border-sky-400/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-5 shrink-0 font-mono font-bold text-sky-400">
                          12.
                        </span>
                        {imp ? (
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-white">
                              {imp.player.name}
                              {imp.player.isOverseas && (
                                <span className="ml-1 text-[10px] text-sky-400">
                                  ✈️
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {imp.player.playingRole
                                ? PLAYING_ROLE_LABELS[imp.player.playingRole]
                                : imp.player.role}{' '}
                              • OVR {imp.player.ratings.overall}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">
                            No Impact Sub — tap a Bench player
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 rounded bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-300">
                        IMP
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <div className="mb-1 font-bold tracking-wider text-slate-400 uppercase">
                  Bench ({benchSquad.length})
                </div>
                {benchSquad.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3 text-slate-500">
                    No bench players remaining.
                  </div>
                ) : (
                  benchSquad.map((s) => {
                    const isPicked = swapPickId === s.player.id;
                    return (
                      <button
                        key={s.player.id}
                        type="button"
                        onClick={() => handleSwapTap(s.player.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          isPicked
                            ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50'
                            : swapPickId
                              ? 'border-slate-700 bg-slate-950/60 hover:border-amber-400/60'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">
                            {s.player.name}
                            {s.player.isOverseas && (
                              <span className="ml-1 text-[10px] text-sky-400">
                                ✈️
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {s.player.playingRole
                              ? PLAYING_ROLE_LABELS[s.player.playingRole]
                              : s.player.role}{' '}
                            • OVR {s.player.ratings.overall}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300">
                          {formatINR(s.priceLakhs)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {lineupError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 md:col-span-5">
                  {lineupError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 px-5 py-3">
              <button
                type="button"
                onClick={() => setLineupModalOpen(false)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const xiPlayers = draftXI
                    .map((id) => activeTeam.squad.find((s) => s.player.id === id))
                    .filter(Boolean);
                  const osXI = xiPlayers.filter((s) => s!.player.isOverseas).length;
                  if (osXI > 4) {
                    setLineupError('Max 4 overseas players allowed in Playing XI.');
                    return;
                  }
                  if (!xiPlayers.some((s) => s!.player.role === 'WK')) {
                    setLineupError('Playing XI must include at least 1 Wicketkeeper.');
                    return;
                  }
                  if (draftImpact) {
                    if (draftXI.includes(draftImpact)) {
                      setLineupError('Impact Player cannot also be in Playing XI.');
                      return;
                    }
                    const impObj = activeTeam.squad.find(
                      (s) => s.player.id === draftImpact
                    );
                    if (impObj?.player.isOverseas && osXI >= 4) {
                      setLineupError(
                        'Overseas Impact Sub not allowed with 4 overseas starters.'
                      );
                      return;
                    }
                    if (draftImpact === draftCap || draftImpact === draftVc) {
                      setLineupError('Captain/Vice-Captain cannot be Impact Sub.');
                      return;
                    }
                  }
                  onSetLeadership?.(draftCap, draftVc, draftWk);
                  onSetCustomLineup?.(draftXI, draftImpact);
                  setLineupModalOpen(false);
                }}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Save Lineup
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
