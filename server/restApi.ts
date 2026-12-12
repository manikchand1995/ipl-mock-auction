import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import playersData from '../shared/data/players.json';
import {
  IPL_2027_PURSE_LAKHS,
  IPL_2027_RETAINED_NAMES,
  IPL_FRANCHISES,
} from '../shared/constants';
import { Player, RoomConfig } from '../shared/types';
import { AuctionEngine } from './AuctionEngine';
import { RoomManager } from './RoomManager';

const allPlayers = playersData as Player[];

function getToken(req: Request): string {
  const header = req.headers['x-player-token'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  const bodyToken = req.body?.playerToken;
  if (typeof bodyToken === 'string' && bodyToken.trim()) return bodyToken.trim();
  return '';
}

function requireRoomAndSession(
  roomManager: RoomManager,
  req: Request,
  res: Response
): { engine: AuctionEngine; playerToken: string; displayName: string } | null {
  const code = String(req.params.code || '').toUpperCase();
  const engine = roomManager.getRoom(code);
  if (!engine) {
    res.status(404).json({ ok: false, error: 'Room not found' });
    return null;
  }
  const playerToken = getToken(req);
  if (!playerToken) {
    res.status(401).json({ ok: false, error: 'Missing playerToken (body or x-player-token header)' });
    return null;
  }
  const session = roomManager.getSessionByToken(playerToken);
  if (!session || session.roomCode !== engine.roomCode) {
    res.status(403).json({ ok: false, error: 'Invalid session for this room' });
    return null;
  }
  return { engine, playerToken, displayName: session.displayName };
}

export function createRestApiRouter(
  roomManager: RoomManager,
  emitReaction: (roomCode: string, emoji: string, senderName: string) => void
): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'IPL Auction REST API Running',
      activeRooms: roomManager.getRoomCount(),
    });
  });

  router.get('/players', (req, res) => {
    const setFilter = typeof req.query.set === 'string' ? req.query.set.toUpperCase() : null;
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.toUpperCase() : null;
    const search = typeof req.query.search === 'string' ? req.query.search.toLowerCase() : null;
    const uncapped = req.query.uncapped;

    let list = allPlayers;
    if (setFilter) list = list.filter((p) => p.set === setFilter);
    if (roleFilter) list = list.filter((p) => p.role === roleFilter);
    if (search) list = list.filter((p) => p.name.toLowerCase().includes(search));
    if (uncapped === 'true') list = list.filter((p) => p.isUncapped);
    if (uncapped === 'false') list = list.filter((p) => !p.isUncapped);

    res.json({ ok: true, count: list.length, players: list });
  });

  router.get('/franchises', (_req, res) => {
    const franchises = IPL_FRANCHISES.map((f) => ({
      ...f,
      official2027PurseLakhs: IPL_2027_PURSE_LAKHS[f.id] ?? 12000,
      official2027RetainedCount: (IPL_2027_RETAINED_NAMES[f.id] ?? []).length,
      official2027RetainedNames: IPL_2027_RETAINED_NAMES[f.id] ?? [],
    }));
    res.json({ ok: true, franchises });
  });

  router.post('/rooms', (req, res) => {
    const displayName = String(req.body?.displayName || 'AI Agent').trim();
    const preferredTeamId = req.body?.preferredTeamId as string | undefined;
    const config = req.body?.config as Partial<RoomConfig> | undefined;

    const { engine, session } = roomManager.createRoom(
      displayName,
      { mode: 'MULTIPLAYER', ...config },
      undefined
    );
    if (preferredTeamId) {
      engine.assignHumanToTeam(
        preferredTeamId,
        session.playerToken,
        session.displayName
      );
    }
    const assigned = engine.getTeamByToken(session.playerToken);
    res.status(201).json({
      ok: true,
      roomCode: engine.roomCode,
      playerToken: session.playerToken,
      assignedTeamId: assigned?.franchise.id ?? null,
      state: engine.getPublicState(),
    });
  });

  router.get('/rooms/:code', (req, res) => {
    const engine = roomManager.getRoom(String(req.params.code || '').toUpperCase());
    if (!engine) {
      res.status(404).json({ ok: false, error: 'Room not found' });
      return;
    }
    res.json({ ok: true, state: engine.getPublicState() });
  });

  router.post('/rooms/:code/join', (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    const displayName = String(req.body?.displayName || 'AI Agent').trim();
    const joined = roomManager.joinRoom(code, displayName, null);
    if (!joined.ok) {
      res.status(400).json({ ok: false, error: joined.error });
      return;
    }
    const { engine, session } = joined;
    const preferredTeamId = req.body?.preferredTeamId as string | undefined;
    if (preferredTeamId) {
      engine.assignHumanToTeam(
        preferredTeamId,
        session.playerToken,
        session.displayName
      );
    }
    engine.addSystemMessage(`${session.displayName} joined the room.`);
    const assigned = engine.getTeamByToken(session.playerToken);
    res.json({
      ok: true,
      roomCode: engine.roomCode,
      playerToken: session.playerToken,
      assignedTeamId: assigned?.franchise.id ?? null,
      state: engine.getPublicState(),
    });
  });

  router.post('/rooms/:code/team', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const teamId = String(req.body?.teamId || '');
    const ok = ctx.engine.assignHumanToTeam(teamId, ctx.playerToken, ctx.displayName);
    if (!ok) {
      res.status(400).json({ ok: false, error: 'Team unavailable or not in LOBBY phase' });
      return;
    }
    res.json({ ok: true, assignedTeamId: teamId, state: ctx.engine.getPublicState() });
  });

  router.patch('/rooms/:code/config', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    if (ctx.engine.hostToken !== ctx.playerToken) {
      res.status(403).json({ ok: false, error: 'Only host can update room config' });
      return;
    }
    ctx.engine.updateConfig((req.body?.config ?? req.body ?? {}) as Partial<RoomConfig>);
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/start', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    if (ctx.engine.hostToken !== ctx.playerToken) {
      res.status(403).json({ ok: false, error: 'Only host can start auction' });
      return;
    }
    ctx.engine.startAuction();
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/retentions', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    if (!team) {
      res.status(400).json({ ok: false, error: 'No franchise assigned to this session' });
      return;
    }
    const playerIds = Array.isArray(req.body?.playerIds) ? req.body.playerIds : [];
    const err = ctx.engine.submitHumanRetention(team.franchise.id, playerIds);
    if (err) {
      res.status(400).json({ ok: false, error: err });
      return;
    }
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/bid', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    if (!team) {
      res.status(400).json({ ok: false, error: 'No franchise assigned to this session' });
      return;
    }
    const amountLakhs =
      typeof req.body?.amountLakhs === 'number' ? req.body.amountLakhs : undefined;
    const err = ctx.engine.placeBid(team.franchise.id, amountLakhs, false);
    if (err) {
      res.status(400).json({ ok: false, error: err });
      return;
    }
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/rtm/decision', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    if (!team) {
      res.status(400).json({ ok: false, error: 'No franchise assigned to this session' });
      return;
    }
    const useRTM = Boolean(req.body?.match ?? req.body?.useRTM);
    const err = ctx.engine.resolveRTMDecision(useRTM, team.franchise.id);
    if (err) {
      res.status(400).json({ ok: false, error: err });
      return;
    }
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/rtm/counter', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    if (!team) {
      res.status(400).json({ ok: false, error: 'No franchise assigned to this session' });
      return;
    }
    const raiseLakhs = Math.max(0, Number(req.body?.raiseLakhs ?? 0));
    const err = ctx.engine.submitRTMCounter(team.franchise.id, raiseLakhs);
    if (err) {
      res.status(400).json({ ok: false, error: err });
      return;
    }
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/pause', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    if (ctx.engine.hostToken !== ctx.playerToken) {
      res.status(403).json({ ok: false, error: 'Only host can pause/resume' });
      return;
    }
    ctx.engine.togglePause();
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/skip', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    ctx.engine.skipCurrentLot(team?.franchise.id);
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/accelerated', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    if (ctx.engine.hostToken !== ctx.playerToken) {
      res.status(403).json({ ok: false, error: 'Only host can trigger accelerated round' });
      return;
    }
    ctx.engine.triggerAcceleratedRound();
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/end', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    if (ctx.engine.hostToken !== ctx.playerToken) {
      res.status(403).json({ ok: false, error: 'Only host can end auction' });
      return;
    }
    ctx.engine.completeAuction();
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/simulate-remaining', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    if (ctx.engine.hostToken !== ctx.playerToken) {
      res.status(403).json({ ok: false, error: 'Only host can simulate remaining auction' });
      return;
    }
    ctx.engine.simulateRemainingAuction();
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/simulate-season', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    ctx.engine.simulateSeason();
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/lineup', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    if (!team) {
      res.status(400).json({ ok: false, error: 'No franchise assigned to this session' });
      return;
    }
    const xiIds = Array.isArray(req.body?.xiIds) ? req.body.xiIds : [];
    const impactId = req.body?.impactId ?? null;
    const err = ctx.engine.setCustomLineup(team.franchise.id, xiIds, impactId);
    if (err) {
      res.status(400).json({ ok: false, error: err });
      return;
    }
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/leadership', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    if (!team) {
      res.status(400).json({ ok: false, error: 'No franchise assigned to this session' });
      return;
    }
    const err = ctx.engine.setLeadership(
      team.franchise.id,
      req.body?.captainId ?? null,
      req.body?.viceCaptainId ?? null,
      req.body?.wicketkeeperId
    );
    if (err) {
      res.status(400).json({ ok: false, error: err });
      return;
    }
    res.json({ ok: true, state: ctx.engine.getPublicState() });
  });

  router.post('/rooms/:code/chat', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ ok: false, error: 'Chat text is required' });
      return;
    }
    const team = ctx.engine.getTeamByToken(ctx.playerToken);
    ctx.engine.addChatMessage(
      ctx.displayName,
      team?.franchise.shortName ?? null,
      text
    );
    res.json({ ok: true, id: uuidv4() });
  });

  router.post('/rooms/:code/reaction', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    const emoji = String(req.body?.emoji || '').trim().slice(0, 8);
    if (!emoji) {
      res.status(400).json({ ok: false, error: 'Emoji is required' });
      return;
    }
    emitReaction(ctx.engine.roomCode, emoji, ctx.displayName);
    res.json({ ok: true });
  });

  router.post('/rooms/:code/leave', (req, res) => {
    const ctx = requireRoomAndSession(roomManager, req, res);
    if (!ctx) return;
    roomManager.leaveRoomByToken(ctx.playerToken);
    res.json({ ok: true });
  });

  return router;
}
