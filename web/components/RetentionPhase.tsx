'use client';

import { CheckCircle2, Lock, Shield } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getIPL2027RetainedPriceLakhs,
  IPL_2027_PURSE_LAKHS,
  IPL_2027_RETAINED_NAMES,
} from '@shared/constants';
import playersData from '@shared/data/players.json';
import { calculateRetentionCostLakhs, formatINR } from '@shared/rules';
import { Player, PublicRoomState } from '@shared/types';

interface RetentionPhaseProps {
  state: PublicRoomState;
  playerToken: string;
  onSubmitRetention: (playerIds: string[]) => void;
  onForceStartBidding: () => void;
}

export default function RetentionPhase({
  state,
  playerToken,
  onSubmitRetention,
  onForceStartBidding,
}: RetentionPhaseProps) {
  const isHost = state.hostToken === playerToken;
  const myTeam = Object.values(state.teams).find(
    (t) => t.playerToken === playerToken
  );

  const eligiblePlayers = useMemo(() => {
    if (!myTeam) return [];
    return (playersData as Player[])
      .filter((p) => p.previousTeamId === myTeam.franchise.id)
      .sort((a, b) => b.ratings.overall - a.ratings.overall);
  }, [myTeam]);

  const isMegaAuction = state.config.auctionFormat === 'MEGA_AUCTION';

  const officialRetainedIds = useMemo(() => {
    if (!myTeam || isMegaAuction) return [];
    const names = IPL_2027_RETAINED_NAMES[myTeam.franchise.id] ?? [];
    const nameSet = new Set(names.map((n) => n.toLowerCase()));
    return eligiblePlayers
      .filter((p) => nameSet.has(p.name.toLowerCase()))
      .map((p) => p.id);
  }, [myTeam, eligiblePlayers, isMegaAuction]);

  const [selectedIds, setSelectedIds] = useState<string[]>(officialRetainedIds);
  const [initializedTeamId, setInitializedTeamId] = useState<string | null>(
    myTeam?.franchise.id ?? null
  );

  useEffect(() => {
    if (myTeam && myTeam.franchise.id !== initializedTeamId) {
      setSelectedIds(officialRetainedIds);
      setInitializedTeamId(myTeam.franchise.id);
    }
  }, [myTeam, initializedTeamId, officialRetainedIds]);

  const selectedPlayers = eligiblePlayers.filter((p) =>
    selectedIds.includes(p.id)
  );
  const teamId = myTeam?.franchise.id ?? '';
  const officialPurse =
    IPL_2027_PURSE_LAKHS[teamId] ?? state.config.totalPurseLakhs;
  const officialRoster = IPL_2027_RETAINED_NAMES[teamId] ?? [];
  const keptNames = new Set(selectedPlayers.map((p) => p.name.toLowerCase()));
  const releasedRefund = officialRoster.reduce((sum, name) => {
    if (keptNames.has(name.toLowerCase())) return sum;
    return (
      sum +
      getIPL2027RetainedPriceLakhs(teamId, name, state.config.totalPurseLakhs)
    );
  }, 0);
  const megaCost = calculateRetentionCostLakhs(selectedPlayers);
  const purseEnteringAuction = isMegaAuction
    ? Math.max(0, state.config.totalPurseLakhs - megaCost)
    : Math.min(state.config.totalPurseLakhs, officialPurse + releasedRefund);
  const totalCost = isMegaAuction
    ? megaCost
    : Math.max(0, state.config.totalPurseLakhs - purseEnteringAuction);
  const rtmUnlocked = isMegaAuction
    ? Math.max(0, state.config.maxRetentionsAndRTM - selectedIds.length)
    : 0;
  const cappedCount = selectedPlayers.filter((p) => !p.isUncapped).length;
  const uncappedCount = selectedPlayers.filter((p) => p.isUncapped).length;

  const isLocked = myTeam
    ? state.retentionReadyTeams.includes(myTeam.franchise.id)
    : true;

  const overseasCount = selectedPlayers.filter((p) => p.isOverseas).length;

  const humanTeams = Object.values(state.teams).filter(
    (t) => t.ownerType === 'HUMAN'
  );
  const isSingleHuman = humanTeams.length <= 1;
  const otherHumansPending = humanTeams.some(
    (t) =>
      t.franchise.id !== myTeam?.franchise.id &&
      !state.retentionReadyTeams.includes(t.franchise.id)
  );

  const togglePlayer = (id: string) => {
    if (isLocked) return;
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else {
      const candidate = eligiblePlayers.find((p) => p.id === id);
      if (!candidate) return;
      if (isMegaAuction) {
        if (selectedIds.length >= state.config.maxRetentionsAndRTM) return;
        if (candidate.isUncapped && uncappedCount >= 2) return;
        if (!candidate.isUncapped && cappedCount >= 5) return;
      } else if (
        candidate.isOverseas &&
        overseasCount >= state.config.maxOverseas
      ) {
        return;
      }
      setSelectedIds([...selectedIds, id]);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-amber-400 uppercase">
            <Shield className="h-4 w-4" />{' '}
            {isMegaAuction
              ? 'Mega Auction — Retention & RTM Phase'
              : 'IPL 2027 Mini Auction — Retention Phase'}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">
            {myTeam
              ? `${myTeam.franchise.name} — ${isMegaAuction ? 'Retain Core Players' : 'Retained Squad'}`
              : 'Waiting for Managers to Lock Retentions'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {isMegaAuction
              ? `Retain up to ${state.config.maxRetentionsAndRTM} players. Unused slots become RTM Cards in the live auction.`
              : 'Official IPL 2027 retained players are pre-selected. Uncheck any player to release them and free up purse before locking.'}
            {myTeam && (
              <span className="ml-2 text-slate-300">
                {isMegaAuction
                  ? `(Capped ${cappedCount}/5 • Uncapped ${uncappedCount}/2 • RTM ${rtmUnlocked})`
                  : `(Retained ${selectedIds.length} • Overseas ${overseasCount}/${state.config.maxOverseas})`}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {myTeam && !isLocked && (
            <button
              onClick={() => onSubmitRetention(selectedIds)}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Lock className="h-4 w-4" />
              {isSingleHuman
                ? `Confirm Retentions & Start Auction (${selectedIds.length})`
                : `Lock My Retentions (${selectedIds.length})`}
            </button>
          )}
          {isHost && (!myTeam || isLocked) && otherHumansPending && (
            <button
              onClick={onForceStartBidding}
              className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
              title="Start live bidding immediately without waiting for other human managers"
            >
              Skip Waiting &amp; Start Bidding
            </button>
          )}
        </div>
      </div>

      {Object.values(state.teams).some((t) => t.ownerType === 'HUMAN') && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-2.5 text-xs">
          <span className="font-semibold text-slate-400">Human Managers:</span>
          {Object.values(state.teams)
            .filter((t) => t.ownerType === 'HUMAN')
            .map((t) => {
              const ready = state.retentionReadyTeams.includes(t.franchise.id);
              return (
                <span
                  key={t.franchise.id}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${
                    ready
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : !t.isConnected
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  <span>{t.franchise.shortName}</span>
                  <span className="text-[11px] opacity-80">
                    {ready
                      ? '• Locked'
                      : !t.isConnected
                        ? '• Disconnected (Bot taking over)'
                        : '• Selecting...'}
                  </span>
                </span>
              );
            })}
        </div>
      )}

      {myTeam && (
        <div className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:grid-cols-3">
          <div>
            <div className="text-xs text-slate-400">Retention Cost</div>
            <div className="font-mono text-xl font-bold text-rose-400">
              {formatINR(totalCost)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Purse Entering Auction</div>
            <div className="font-mono text-xl font-bold text-emerald-400">
              {formatINR(purseEnteringAuction)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">
              {isMegaAuction ? 'RTM Cards Unlocked' : 'Retained Players'}
            </div>
            <div className="font-mono text-xl font-bold text-amber-300">
              {isMegaAuction
                ? `${rtmUnlocked} Cards`
                : `${selectedIds.length} Players`}
            </div>
          </div>
        </div>
      )}

      {myTeam && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {eligiblePlayers.map((p) => {
            const active = selectedIds.includes(p.id);
            return (
              <button
                key={p.id}
                disabled={isLocked}
                onClick={() => togglePlayer(p.id)}
                className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/15'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                } ${isLocked ? 'opacity-70' : ''}`}
              >
                <div>
                  <div className="flex items-center gap-2 font-semibold text-white">
                    {p.name}
                    {p.isOverseas && <span className="text-xs">✈️</span>}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {p.role} • OVR {p.ratings.overall} •{' '}
                    {p.isUncapped ? 'Uncapped' : 'Capped'} •{' '}
                    {formatINR(
                      getIPL2027RetainedPriceLakhs(
                        teamId,
                        p.name,
                        state.config.totalPurseLakhs
                      )
                    )}
                  </div>
                </div>
                {active && <CheckCircle2 className="h-5 w-5 text-emerald-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
