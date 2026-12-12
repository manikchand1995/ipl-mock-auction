import { Request, Response } from 'express';
import playersData from '../shared/data/players.json';
import {
  IPL_2027_PURSE_LAKHS,
  IPL_2027_RETAINED_NAMES,
  IPL_FRANCHISES,
} from '../shared/constants';
import { Player, RoomConfig } from '../shared/types';
import { RoomManager } from './RoomManager';

const allPlayers = playersData as Player[];

interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const MCP_TOOLS: McpToolDef[] = [
  {
    name: 'list_franchises',
    description: 'List all 10 IPL franchises with home grounds and official IPL 2027 purses/retentions.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_players',
    description: 'Search/filter the IPL player pool by set, role (BAT/BOWL/AR/WK), uncapped flag, or name.',
    inputSchema: {
      type: 'object',
      properties: {
        set: { type: 'string' },
        role: { type: 'string' },
        search: { type: 'string' },
        uncapped: { type: 'boolean' },
      },
    },
  },
  {
    name: 'create_room',
    description: 'Create a new IPL Auction room (defaults to MULTIPLAYER) and return roomCode + playerToken.',
    inputSchema: {
      type: 'object',
      properties: {
        displayName: { type: 'string' },
        preferredTeamId: { type: 'string' },
        config: { type: 'object' },
      },
    },
  },
  {
    name: 'get_room_state',
    description: 'Get the current public room state (phase, currentLot, teams, purses, squads, chat, grades, seasonResult).',
    inputSchema: {
      type: 'object',
      properties: { roomCode: { type: 'string' } },
      required: ['roomCode'],
    },
  },
  {
    name: 'join_room',
    description: 'Join an existing MULTIPLAYER room as an AI agent and receive playerToken.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        displayName: { type: 'string' },
        preferredTeamId: { type: 'string' },
      },
      required: ['roomCode', 'displayName'],
    },
  },
  {
    name: 'select_team',
    description: 'Claim an available IPL franchise in the lobby.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        teamId: { type: 'string' },
      },
      required: ['roomCode', 'playerToken', 'teamId'],
    },
  },
  {
    name: 'update_room_config',
    description: 'Host-only: update room configuration (auctionFormat, totalPurseLakhs, minSquadSize, maxSquadSize, bidTimerSeconds, aiDifficulty).',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        config: { type: 'object' },
      },
      required: ['roomCode', 'playerToken', 'config'],
    },
  },
  {
    name: 'start_auction',
    description: 'Host-only: start the auction from the lobby.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'submit_retentions',
    description: 'Submit/lock retained player IDs for your franchise during RETENTION phase.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        playerIds: { type: 'array', items: { type: 'string' } },
      },
      required: ['roomCode', 'playerToken', 'playerIds'],
    },
  },
  {
    name: 'place_bid',
    description: 'Place a bid on the current active lot during BIDDING phase.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        amountLakhs: { type: 'number' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'rtm_decision',
    description: 'Match or pass when your franchise holds the RTM card during RTM_DECISION phase.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        match: { type: 'boolean' },
      },
      required: ['roomCode', 'playerToken', 'match'],
    },
  },
  {
    name: 'rtm_counter',
    description: 'Raise or keep your winning bid during RTM_COUNTER phase.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        raiseLakhs: { type: 'number' },
      },
      required: ['roomCode', 'playerToken', 'raiseLakhs'],
    },
  },
  {
    name: 'toggle_pause',
    description: 'Host-only: pause or resume live bidding.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'skip_current_lot',
    description: 'Skip the current lot (simulated across AI teams).',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'trigger_accelerated_round',
    description: 'Host-only: activate accelerated round and re-queue unsold players.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'end_auction',
    description: 'Host-only: end the auction early and compute squad grades.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'simulate_remaining_auction',
    description: 'Host-only: simulate all remaining auction lots and finalize squads.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'simulate_season',
    description: 'Simulate the full IPL league + playoff season after the auction completes.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'set_lineup',
    description: 'Set custom Playing XI batting order (11 player IDs) and optional Impact Sub ID.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        xiIds: { type: 'array', items: { type: 'string' } },
        impactId: { type: ['string', 'null'] },
      },
      required: ['roomCode', 'playerToken', 'xiIds'],
    },
  },
  {
    name: 'set_leadership',
    description: 'Assign Captain, Vice-Captain, and Wicketkeeper for your franchise.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        captainId: { type: ['string', 'null'] },
        viceCaptainId: { type: ['string', 'null'] },
        wicketkeeperId: { type: ['string', 'null'] },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
  {
    name: 'send_chat',
    description: 'Send a chat message in the room chatbox.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        text: { type: 'string' },
      },
      required: ['roomCode', 'playerToken', 'text'],
    },
  },
  {
    name: 'send_reaction',
    description: 'Send a floating emoji reaction in the room.',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
        emoji: { type: 'string' },
      },
      required: ['roomCode', 'playerToken', 'emoji'],
    },
  },
  {
    name: 'leave_room',
    description: 'Leave the room (your franchise hands over cleanly to an AI bot).',
    inputSchema: {
      type: 'object',
      properties: {
        roomCode: { type: 'string' },
        playerToken: { type: 'string' },
      },
      required: ['roomCode', 'playerToken'],
    },
  },
];

function executeTool(
  roomManager: RoomManager,
  emitReaction: (roomCode: string, emoji: string, senderName: string) => void,
  name: string,
  args: Record<string, unknown>
): { ok: boolean; data?: unknown; error?: string } {
  const code = String(args.roomCode || '').toUpperCase();
  const token = String(args.playerToken || '');

  const getCtx = () => {
    const engine = roomManager.getRoom(code);
    if (!engine) return { error: 'Room not found' };
    const session = roomManager.getSessionByToken(token);
    if (!session || session.roomCode !== engine.roomCode) {
      return { error: 'Invalid playerToken for this room' };
    }
    return { engine, session, team: engine.getTeamByToken(token) };
  };

  switch (name) {
    case 'list_franchises':
      return {
        ok: true,
        data: IPL_FRANCHISES.map((f) => ({
          ...f,
          official2027PurseLakhs: IPL_2027_PURSE_LAKHS[f.id] ?? 12000,
          official2027RetainedCount: (IPL_2027_RETAINED_NAMES[f.id] ?? []).length,
        })),
      };
    case 'list_players': {
      let list = allPlayers;
      if (typeof args.set === 'string') {
        const s = args.set.toUpperCase();
        list = list.filter((p) => p.set === s);
      }
      if (typeof args.role === 'string') {
        const r = args.role.toUpperCase();
        list = list.filter((p) => p.role === r);
      }
      if (typeof args.search === 'string') {
        const q = args.search.toLowerCase();
        list = list.filter((p) => p.name.toLowerCase().includes(q));
      }
      if (typeof args.uncapped === 'boolean') {
        list = list.filter((p) => p.isUncapped === args.uncapped);
      }
      return { ok: true, data: { count: list.length, players: list } };
    }
    case 'create_room': {
      const displayName = String(args.displayName || 'AI Agent').trim();
      const { engine, session } = roomManager.createRoom(
        displayName,
        { mode: 'MULTIPLAYER', ...(args.config as Partial<RoomConfig> | undefined) },
        undefined
      );
      if (typeof args.preferredTeamId === 'string') {
        engine.assignHumanToTeam(args.preferredTeamId, session.playerToken, session.displayName);
      }
      return {
        ok: true,
        data: {
          roomCode: engine.roomCode,
          playerToken: session.playerToken,
          assignedTeamId: engine.getTeamByToken(session.playerToken)?.franchise.id ?? null,
          state: engine.getPublicState(),
        },
      };
    }
    case 'get_room_state': {
      const engine = roomManager.getRoom(code);
      if (!engine) return { ok: false, error: 'Room not found' };
      return { ok: true, data: engine.getPublicState() };
    }
    case 'join_room': {
      const joined = roomManager.joinRoom(
        code,
        String(args.displayName || 'AI Agent').trim(),
        null
      );
      if (!joined.ok) return { ok: false, error: joined.error };
      if (typeof args.preferredTeamId === 'string') {
        joined.engine.assignHumanToTeam(
          args.preferredTeamId,
          joined.session.playerToken,
          joined.session.displayName
        );
      }
      joined.engine.addSystemMessage(`${joined.session.displayName} joined the room.`);
      return {
        ok: true,
        data: {
          roomCode: joined.engine.roomCode,
          playerToken: joined.session.playerToken,
          assignedTeamId:
            joined.engine.getTeamByToken(joined.session.playerToken)?.franchise.id ?? null,
          state: joined.engine.getPublicState(),
        },
      };
    }
    case 'select_team': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      const ok = ctx.engine.assignHumanToTeam(
        String(args.teamId || ''),
        token,
        ctx.session.displayName
      );
      return ok
        ? { ok: true, data: ctx.engine.getPublicState() }
        : { ok: false, error: 'Team unavailable or not in LOBBY phase' };
    }
    case 'update_room_config': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (ctx.engine.hostToken !== token) return { ok: false, error: 'Only host can update config' };
      ctx.engine.updateConfig((args.config ?? {}) as Partial<RoomConfig>);
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'start_auction': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (ctx.engine.hostToken !== token) return { ok: false, error: 'Only host can start auction' };
      ctx.engine.startAuction();
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'submit_retentions': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (!ctx.team) return { ok: false, error: 'No franchise assigned' };
      const err = ctx.engine.submitHumanRetention(
        ctx.team.franchise.id,
        Array.isArray(args.playerIds) ? (args.playerIds as string[]) : []
      );
      return err ? { ok: false, error: err } : { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'place_bid': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (!ctx.team) return { ok: false, error: 'No franchise assigned' };
      const err = ctx.engine.placeBid(
        ctx.team.franchise.id,
        typeof args.amountLakhs === 'number' ? args.amountLakhs : undefined,
        false
      );
      return err ? { ok: false, error: err } : { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'rtm_decision': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (!ctx.team) return { ok: false, error: 'No franchise assigned' };
      const err = ctx.engine.resolveRTMDecision(Boolean(args.match), ctx.team.franchise.id);
      return err ? { ok: false, error: err } : { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'rtm_counter': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (!ctx.team) return { ok: false, error: 'No franchise assigned' };
      const err = ctx.engine.submitRTMCounter(
        ctx.team.franchise.id,
        Math.max(0, Number(args.raiseLakhs ?? 0))
      );
      return err ? { ok: false, error: err } : { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'toggle_pause': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (ctx.engine.hostToken !== token) return { ok: false, error: 'Only host can pause/resume' };
      ctx.engine.togglePause();
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'skip_current_lot': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      ctx.engine.skipCurrentLot(ctx.team?.franchise.id);
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'trigger_accelerated_round': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (ctx.engine.hostToken !== token) return { ok: false, error: 'Only host can trigger accelerated round' };
      ctx.engine.triggerAcceleratedRound();
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'end_auction': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (ctx.engine.hostToken !== token) return { ok: false, error: 'Only host can end auction' };
      ctx.engine.completeAuction();
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'simulate_remaining_auction': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (ctx.engine.hostToken !== token) return { ok: false, error: 'Only host can simulate remaining' };
      ctx.engine.simulateRemainingAuction();
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'simulate_season': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      ctx.engine.simulateSeason();
      return { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'set_lineup': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (!ctx.team) return { ok: false, error: 'No franchise assigned' };
      const err = ctx.engine.setCustomLineup(
        ctx.team.franchise.id,
        Array.isArray(args.xiIds) ? (args.xiIds as string[]) : [],
        (args.impactId as string | null | undefined) ?? null
      );
      return err ? { ok: false, error: err } : { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'set_leadership': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      if (!ctx.team) return { ok: false, error: 'No franchise assigned' };
      const err = ctx.engine.setLeadership(
        ctx.team.franchise.id,
        (args.captainId as string | null | undefined) ?? null,
        (args.viceCaptainId as string | null | undefined) ?? null,
        args.wicketkeeperId as string | null | undefined
      );
      return err ? { ok: false, error: err } : { ok: true, data: ctx.engine.getPublicState() };
    }
    case 'send_chat': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      ctx.engine.addChatMessage(
        ctx.session.displayName,
        ctx.team?.franchise.shortName ?? null,
        String(args.text || '')
      );
      return { ok: true, data: { sent: true } };
    }
    case 'send_reaction': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      emitReaction(
        ctx.engine.roomCode,
        String(args.emoji || '🔥').slice(0, 8),
        ctx.session.displayName
      );
      return { ok: true, data: { sent: true } };
    }
    case 'leave_room': {
      const ctx = getCtx();
      if ('error' in ctx) return { ok: false, error: ctx.error };
      roomManager.leaveRoomByToken(token);
      return { ok: true, data: { left: true } };
    }
    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

export function createMcpHandler(
  roomManager: RoomManager,
  emitReaction: (roomCode: string, emoji: string, senderName: string) => void
) {
  return (req: Request, res: Response) => {
    const body = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };
    const id = body?.id ?? null;
    const method = body?.method;

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'ipl-auction-simulator', version: '1.0.0' },
        },
      });
      return;
    }

    if (method === 'notifications/initialized') {
      res.status(204).end();
      return;
    }

    if (method === 'ping') {
      res.json({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      res.json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const name = String(body.params?.name || '');
      const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
      const outcome = executeTool(roomManager, emitReaction, name, args);
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(outcome.ok ? outcome.data : { error: outcome.error }),
            },
          ],
          isError: !outcome.ok,
        },
      });
      return;
    }

    res.status(400).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${String(method)}` },
    });
  };
}
