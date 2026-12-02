'use client';

import { Check, ChevronDown, Copy, Eye, Play, Settings, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getIPL2027RetainedPriceLakhs,
  IPL_2027_RETAINED_NAMES,
} from '@shared/constants';
import { formatINR } from '@shared/rules';
import { PublicRoomState, RoomConfig } from '@shared/types';
import TeamLogo from './TeamLogo';

interface LobbyViewProps {
  state: PublicRoomState;
  playerToken: string;
  onSelectTeam: (teamId: string) => void;
  onUpdateConfig: (patch: Partial<RoomConfig>) => void;
  onStartAuction: () => void;
}

export default function LobbyView({
  state,
  playerToken,
  onSelectTeam,
  onUpdateConfig,
  onStartAuction,
}: LobbyViewProps) {
  const [copied, setCopied] = useState(false);
  const [retainedPreviewOpen, setRetainedPreviewOpen] = useState(false);
  const [previewTeamId, setPreviewTeamId] = useState('csk');
  const [minDraft, setMinDraft] = useState(String(state.config.minSquadSize));
  const [maxDraft, setMaxDraft] = useState(String(state.config.maxSquadSize));
  const [timerDraft, setTimerDraft] = useState(String(state.config.bidTimerSeconds));
  const isHost = state.hostToken === playerToken;

  useEffect(() => {
    setMinDraft(String(state.config.minSquadSize));
    setMaxDraft(String(state.config.maxSquadSize));
    setTimerDraft(String(state.config.bidTimerSeconds));
  }, [
    state.config.minSquadSize,
    state.config.maxSquadSize,
    state.config.bidTimerSeconds,
  ]);

  const parsedMin = Number(minDraft);
  const parsedMax = Number(maxDraft);
  const parsedTimer = Number(timerDraft);
  const minValid = Number.isFinite(parsedMin) && parsedMin >= 11 && parsedMin <= 20;
  const maxValid = Number.isFinite(parsedMax) && parsedMax >= 18 && parsedMax <= 30;
  const timerValid = Number.isFinite(parsedTimer) && parsedTimer >= 5 && parsedTimer <= 25;
  const orderValid = minValid && maxValid && parsedMin <= parsedMax;
  const rulesError = !minValid
    ? 'Min Squad must be between 11 and 20.'
    : !maxValid
      ? 'Max Squad must be between 18 and 30.'
      : !orderValid
        ? 'Min Squad cannot exceed Max Squad.'
        : !timerValid
          ? 'Bid Timer must be between 5s and 25s.'
          : null;

  const commitMinSquad = () => {
    const clamped = Math.min(20, Math.max(11, Math.round(Number(minDraft) || 18)));
    setMinDraft(String(clamped));
    if (clamped > state.config.maxSquadSize) {
      setMaxDraft(String(clamped));
      onUpdateConfig({ minSquadSize: clamped, maxSquadSize: clamped });
    } else {
      onUpdateConfig({ minSquadSize: clamped });
    }
  };

  const commitMaxSquad = () => {
    const clamped = Math.min(
      30,
      Math.max(state.config.minSquadSize, Math.max(18, Math.round(Number(maxDraft) || 25)))
    );
    setMaxDraft(String(clamped));
    onUpdateConfig({ maxSquadSize: clamped });
  };

  const commitTimer = () => {
    const clamped = Math.min(25, Math.max(5, Math.round(Number(timerDraft) || 12)));
    setTimerDraft(String(clamped));
    onUpdateConfig({ bidTimerSeconds: clamped });
  };

  const copyInvite = () => {
    const url = `${window.location.origin}/room/${state.roomCode}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-400 uppercase">
            <Users className="h-4 w-4" />
            {state.config.mode === 'SINGLE_PLAYER'
              ? 'Single Player vs AI'
              : 'Multiplayer Auction Room'}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Room <span className="font-mono text-amber-400">{state.roomCode}</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {state.config.mode === 'MULTIPLAYER' && (
            <button
              onClick={copyInvite}
              className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? 'Invite Link Copied!' : 'Copy Invite Link'}
            </button>
          )}

          {state.config.enableRetentionAndRTM && (
            <button
              type="button"
              onClick={() => setRetainedPreviewOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              <Eye className="h-4 w-4 text-emerald-400" />
              View Retained Squads
            </button>
          )}

          {isHost && (
            <button
              disabled={Boolean(rulesError)}
              onClick={onStartAuction}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Auction
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Franchise Selection Grid */}
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">
            Select Your Franchise (Empty slots auto-fill with AI)
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.values(state.teams).map((team) => {
              const isMine = team.playerToken === playerToken;
              const isTakenByOtherHuman = team.ownerType === 'HUMAN' && !isMine;
              return (
                <button
                  key={team.franchise.id}
                  disabled={isTakenByOtherHuman}
                  onClick={() => onSelectTeam(team.franchise.id)}
                  className={`flex flex-col gap-2 rounded-xl border p-4 text-left transition ${
                    isMine
                      ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/50'
                      : isTakenByOtherHuman
                        ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 opacity-60'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-600 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamLogo teamId={team.franchise.id} size={42} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">
                          {team.franchise.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          {team.ownerType === 'HUMAN'
                            ? `👤 ${team.ownerName}${isMine ? ' (You)' : ''}`
                            : `🤖 AI (${team.aiPersonality.replace('_', ' ')})`}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-xs font-bold text-amber-300">
                        {formatINR(team.remainingPurseLakhs)}
                      </div>
                      {state.config.auctionFormat === 'MEGA_AUCTION' ? (
                        <div className="text-[10px] text-sky-400">
                          0–6 retentions • 6 RTM
                        </div>
                      ) : state.config.enableRetentionAndRTM ? (
                        <div className="text-[10px] text-emerald-400">
                          {(IPL_2027_RETAINED_NAMES[team.franchise.id] ?? []).length} retained
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                    <span className="truncate">
                      🏟️ {team.franchise.homeGround.city} •{' '}
                      <strong className="text-sky-300">
                        {team.franchise.homeGround.pitchLabel}
                      </strong>
                    </span>
                    <span className="font-mono text-slate-300">
                      Par {team.franchise.homeGround.parScore}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Host Rules Configurator */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-wider text-slate-300 uppercase">
            <Settings className="h-4 w-4 text-amber-400" />
            Room Rules {!isHost && '(Host Only)'}
          </div>

          <div className="space-y-4 text-sm">
            {!state.config.enableRetentionAndRTM && (
              <div>
                <label
                  htmlFor="lobby-total-purse"
                  className="mb-1 flex justify-between text-xs text-slate-400"
                >
                  <span>Total Purse</span>
                  <span className="font-mono text-amber-300">
                    {formatINR(state.config.totalPurseLakhs)}
                  </span>
                </label>
                <div className="relative">
                  <select
                    id="lobby-total-purse"
                    name="totalPurseLakhs"
                    disabled={!isHost}
                    value={state.config.totalPurseLakhs}
                    onChange={(e) =>
                      onUpdateConfig({ totalPurseLakhs: Number(e.target.value) })
                    }
                    className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-950 py-2 pr-10 pl-3 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60"
                  >
                  <option value={9000}>₹90 Cr</option>
                  <option value={10000}>₹100 Cr (Classic)</option>
                  <option value={12000}>₹120 Cr (Standard)</option>
                  <option value={15000}>₹150 Cr (High Budget)</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="lobby-min-squad"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Min Squad (11–20)
                </label>
                <input
                  id="lobby-min-squad"
                  name="minSquadSize"
                  type="number"
                  min={11}
                  max={20}
                  disabled={!isHost}
                  value={minDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMinDraft(val);
                    const n = Number(val);
                    if (Number.isFinite(n) && n >= 11 && n <= 20 && n <= state.config.maxSquadSize) {
                      onUpdateConfig({ minSquadSize: n });
                    }
                  }}
                  onBlur={commitMinSquad}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="lobby-max-squad"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Max Squad (18–30)
                </label>
                <input
                  id="lobby-max-squad"
                  name="maxSquadSize"
                  type="number"
                  min={18}
                  max={30}
                  disabled={!isHost}
                  value={maxDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMaxDraft(val);
                    const n = Number(val);
                    if (Number.isFinite(n) && n >= 18 && n <= 30 && n >= state.config.minSquadSize) {
                      onUpdateConfig({ maxSquadSize: n });
                    }
                  }}
                  onBlur={commitMaxSquad}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60"
                />
              </div>
            </div>

            {rulesError && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {rulesError}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="lobby-bid-timer"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Bid Timer (5–25s)
                </label>
                <input
                  id="lobby-bid-timer"
                  name="bidTimerSeconds"
                  type="number"
                  min={5}
                  max={25}
                  disabled={!isHost}
                  value={timerDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTimerDraft(val);
                    const n = Number(val);
                    if (Number.isFinite(n) && n >= 5 && n <= 25) {
                      onUpdateConfig({ bidTimerSeconds: n });
                    }
                  }}
                  onBlur={commitTimer}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="lobby-ai-difficulty"
                  className="mb-1 block text-xs text-slate-400"
                >
                  AI Difficulty
                </label>
                <div className="relative">
                  <select
                    id="lobby-ai-difficulty"
                    name="aiDifficulty"
                    disabled={!isHost}
                    value={state.config.aiDifficulty}
                    onChange={(e) =>
                      onUpdateConfig({
                        aiDifficulty: e.target.value as RoomConfig['aiDifficulty'],
                      })
                    }
                    className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-950 py-2 pr-10 pl-3 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60"
                  >
                    <option value="CASUAL">Casual</option>
                    <option value="COMPETITIVE">Competitive</option>
                    <option value="SHARK">Shark</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-400">
                Auction Format
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    onUpdateConfig({
                      auctionFormat: 'FRESH',
                      enableRetentionAndRTM: false,
                    })
                  }
                  className={`rounded-xl border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    (state.config.auctionFormat ??
                      (state.config.enableRetentionAndRTM ? 'OFFICIAL_2027' : 'FRESH')) ===
                    'FRESH'
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold">Fresh</div>
                  <div className="mt-0.5 text-[10px] opacity-80">
                    ₹120 Cr
                  </div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    onUpdateConfig({
                      auctionFormat: 'OFFICIAL_2027',
                      enableRetentionAndRTM: true,
                    })
                  }
                  className={`rounded-xl border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    (state.config.auctionFormat ??
                      (state.config.enableRetentionAndRTM ? 'OFFICIAL_2027' : 'FRESH')) ===
                    'OFFICIAL_2027'
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold">IPL 2027</div>
                  <div className="mt-0.5 text-[10px] opacity-80">
                    Official
                  </div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    onUpdateConfig({
                      auctionFormat: 'MEGA_AUCTION',
                      enableRetentionAndRTM: true,
                    })
                  }
                  className={`rounded-xl border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    state.config.auctionFormat === 'MEGA_AUCTION'
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold">Mega RTM</div>
                  <div className="mt-0.5 text-[10px] opacity-80">
                    6 + RTM
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Retained Squads Preview Modal */}
      {retainedPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="text-base font-bold text-white">
                Official IPL 2027 Retained Squads
              </h3>
              <button
                type="button"
                onClick={() => setRetainedPreviewOpen(false)}
                aria-label="Close retained squads"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-slate-800 px-5 py-3">
              {Object.values(state.teams).map((t) => (
                <button
                  key={t.franchise.id}
                  type="button"
                  onClick={() => setPreviewTeamId(t.franchise.id)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    previewTeamId === t.franchise.id
                      ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
                  }`}
                >
                  <TeamLogo teamId={t.franchise.id} size={16} />
                  <span>{t.franchise.shortName}</span>
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {(() => {
                const t = state.teams[previewTeamId];
                const names = IPL_2027_RETAINED_NAMES[previewTeamId] ?? [];
                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-semibold text-white">
                        {t?.franchise.name} ({names.length} retained)
                      </span>
                      <span className="font-mono font-bold text-emerald-400">
                        Purse: {formatINR(t?.remainingPurseLakhs ?? 0)}
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {names.map((name) => (
                        <div
                          key={name}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-white">{name}</span>
                          <span className="font-mono text-amber-300">
                            {formatINR(
                              getIPL2027RetainedPriceLakhs(
                                previewTeamId,
                                name,
                                state.config.totalPurseLakhs
                              )
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
