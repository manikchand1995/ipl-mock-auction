#!/usr/bin/env node
/**
 * Per-Franchise Multi-Model (Ollama / Groq / Gemini) Multiplayer Agent Runner
 *
 * Connects independent AI agents (one per open franchise) to any live
 * MULTIPLAYER room via the IPL Auction REST API (/api/*).
 *
 * Usage:
 *   node server/llama-agents.mjs <ROOM_CODE>
 *
 * Optional env vars:
 *   IPL_AUCTION_URL=http://localhost:4000
 *   OLLAMA_HOST=http://127.0.0.1:11434
 *   OLLAMA_MODEL=llama3.2:latest
 *   GROQ_API_KEY=...
 *   GEMINI_API_KEY=...
 *   TEAMS=mi,rcb,kkr   (defaults to all unclaimed franchises)
 *   TEAM_MODELS="csk=ollama:llama3.2:latest,mi=ollama:phi3:mini,rcb=groq:llama-3.1-8b-instant"
 */

const BASE_URL = (process.env.IPL_AUCTION_URL || 'http://localhost:4000').replace(/\/+$/, '');
const OLLAMA_HOST = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2:latest';
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const ROOM_CODE = (process.argv[2] || '').toUpperCase().trim();

const TEAM_MODELS_MAP = {};
if (process.env.TEAM_MODELS) {
  for (const pair of process.env.TEAM_MODELS.split(',')) {
    const [team, spec] = pair.split('=').map((s) => s.trim());
    if (team && spec) TEAM_MODELS_MAP[team.toLowerCase()] = spec;
  }
}

if (!ROOM_CODE) {
  console.error('Usage: node server/llama-agents.mjs <ROOM_CODE>');
  process.exit(1);
}

const FRANCHISE_PERSONAS = {
  csk: 'Calm, methodical strategists. Value stability, proven experience, role-fit utility players, and spin-bowling all-rounders for Chepauk. Avoid panic bidding.',
  mi: 'Ambitious core-first scouts. Protect Indian nucleus, invest aggressively in generational talent, death-overs pacers, and finishers.',
  rcb: 'High-energy star chasers. Love marquee batting firepower and crowd-pullers, now balancing with reliable death bowlers and Indian finishers.',
  kkr: 'Calculated risk-takers. Favor mystery spinners, X-factor power-hitters, versatile match-winners, and bold bids on players fitting Eden Gardens.',
  srh: 'Disciplined blueprint builders. Prioritize express pace, suffocating spin, and ultra-aggressive modern powerplay batters; avoid noisy emotional wars.',
  dc: 'Youth-focused modern developers. Target high-ceiling Indian prodigies, dynamic anchors, explosive middle-order hitters, and variation bowlers.',
  pbks: 'Fearless wildcard rebuilders. Often flush with purse; willing to trigger blockbuster wars for marquee leaders, explosive batters, and aggressive quicks.',
  gt: 'Clinical, calm pragmatists. Avoid emotional bidding; prize multi-dimensional all-rounders and structured, phase-specific value pieces.',
  lsg: 'Meticulous role-driven blueprint. Target strict functional slots (powerplay enforcers, middle-order anchors, death specialists) with financial muscle.',
  rr: 'Moneyball analytics hunters. Uncover undervalued domestic gems, unconventional talents, and high-utility steals while saving purse for core anchors.',
};

function formatINR(lakhs) {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  return `₹${lakhs} L`;
}

async function api(path, method = 'GET', body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-player-token'] = token;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

async function discoverAvailableModels() {
  const pool = [];
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const data = await res.json();
      for (const m of data.models || []) {
        if (m.name) pool.push(`ollama:${m.name}`);
      }
    }
  } catch {
    // Ollama not running
  }
  if (GROQ_API_KEY) {
    pool.push('groq:llama-3.1-8b-instant');
    pool.push('groq:llama-3.3-70b-versatile');
  }
  if (GEMINI_API_KEY) {
    pool.push('gemini:gemini-2.5-flash');
  }
  if (pool.length === 0) pool.push(`ollama:${OLLAMA_MODEL}`);
  return pool;
}

function parseJsonFromText(raw) {
  const match = String(raw || '').match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

async function askModel(modelSpec, persona, prompt, numPredict = 120) {
  const colonIdx = modelSpec.indexOf(':');
  const provider = colonIdx === -1 ? 'ollama' : modelSpec.slice(0, colonIdx);
  const model = colonIdx === -1 ? modelSpec : modelSpec.slice(colonIdx + 1);
  const systemPrompt = `You are an IPL franchise auction boss. Persona: ${persona} Respond ONLY with valid JSON.`;

  try {
    if (provider === 'groq' && GROQ_API_KEY) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: numPredict,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return parseJsonFromText(data?.choices?.[0]?.message?.content);
    }

    if (provider === 'gemini' && GEMINI_API_KEY) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: numPredict,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(3500),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return parseJsonFromText(data?.candidates?.[0]?.content?.parts?.[0]?.text);
    }

    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        keep_alive: '10m',
        options: { num_predict: numPredict, temperature: 0.4 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return parseJsonFromText(data?.message?.content);
  } catch {
    return null;
  }
}

function getNextBidLakhs(lot) {
  if (!lot.highestBidderTeamId) return lot.player.basePriceLakhs;
  const cur = lot.currentBidLakhs;
  const inc = cur < 100 ? 5 : cur < 200 ? 10 : cur < 500 ? 20 : 25;
  return cur + inc;
}

function isSpinner(p) {
  if (p.playingRole === 'SPIN_BOWL' || p.playingRole === 'SPIN_AR') return true;
  const s = String(p.bowlingStyle || '').toLowerCase();
  return s.includes('break') || s.includes('orthodox') || s.includes('spin');
}

function computeFairValueCapLakhs(team, player, config) {
  const rating = player.ratings.overall;
  let fairValue = player.basePriceLakhs;
  if (rating >= 93) fairValue = 1600 + (rating - 93) * 250;
  else if (rating >= 88) fairValue = 900 + (rating - 88) * 140;
  else if (rating >= 83) fairValue = 450 + (rating - 83) * 90;
  else if (rating >= 78) fairValue = 165 + (rating - 78) * 57;
  else fairValue = Math.max(30, 45 + (rating - 70) * 15);

  const wkCount = team.squad.filter((s) => s.player.role === 'WK').length;
  const bowlCount = team.squad.filter((s) => s.player.role === 'BOWL').length;
  const arCount = team.squad.filter((s) => s.player.role === 'AR').length;
  const batCount = team.squad.filter((s) => s.player.role === 'BAT').length;
  const osCount = team.squad.filter((s) => s.player.isOverseas).length;

  let roleMult = 1.0;
  if (player.role === 'WK') roleMult = wkCount === 0 ? 1.25 : wkCount >= 3 ? 0.55 : 1.0;
  else if (player.role === 'BOWL') roleMult = bowlCount < 5 ? 1.22 : bowlCount >= 8 ? 0.6 : 1.0;
  else if (player.role === 'AR') roleMult = arCount < 3 ? 1.18 : arCount >= 5 ? 0.65 : 1.0;
  else if (player.role === 'BAT') roleMult = batCount < 4 ? 1.14 : batCount >= 7 ? 0.58 : 1.0;

  const osPureSpinner =
    player.isOverseas && player.role === 'BOWL' && isSpinner(player) && rating < 90;

  let scarcityMult = 1.0;
  if (!player.isOverseas) {
    if (!player.isUncapped && rating >= 82) {
      scarcityMult =
        player.role === 'BOWL' || player.role === 'WK' || player.role === 'AR'
          ? 1.22
          : 1.14;
    } else if (player.isUncapped && rating >= 80) {
      scarcityMult = 1.16;
    }
  } else {
    if (osCount >= 7) scarcityMult = 0.45;
    else if (osCount >= 6) scarcityMult = 0.68;
    else if (osCount >= 5) scarcityMult = 0.86;
    if (osPureSpinner) scarcityMult *= 0.52;
  }

  const slotsLeft = Math.max(1, config.minSquadSize - team.squad.length);
  const avgPursePerSlot = team.remainingPurseLakhs / slotsLeft;
  const purseFactor = Math.min(1.25, Math.max(0.55, avgPursePerSlot / 650));

  const format =
    config.auctionFormat ?? (config.enableRetentionAndRTM ? 'OFFICIAL_2027' : 'FRESH');
  const miniBoost =
    format === 'OFFICIAL_2027' && avgPursePerSlot >= 800 && rating >= 86 && !osPureSpinner
      ? 1.18
      : 1.0;

  const seed =
    (team.franchise.id.charCodeAt(0) * 31 +
      player.id.charCodeAt(player.id.length - 1) * 17) %
    25;
  const jitter = 0.9 + seed * 0.01;

  let raw = fairValue * roleMult * scarcityMult * purseFactor * miniBoost * jitter;
  if (osPureSpinner) raw = Math.min(raw, 600);
  return Math.round(raw / 25) * 25;
}

function canAfford(team, config, player, amountLakhs) {
  if (team.squad.length >= config.maxSquadSize) return false;
  if (
    player.isOverseas &&
    team.squad.filter((s) => s.player.isOverseas).length >= config.maxOverseas
  ) {
    return false;
  }
  const slotsAfter = Math.max(0, config.minSquadSize - (team.squad.length + 1));
  return team.remainingPurseLakhs - amountLakhs >= slotsAfter * 30;
}

function validateMegaRetentions(candidateIds, eligiblePlayers, maxTotal = 6) {
  const byId = new Map(eligiblePlayers.map((p) => [p.id, p]));
  const picked = [];
  let capped = 0;
  let uncapped = 0;
  for (const id of candidateIds) {
    if (picked.length >= maxTotal) break;
    const p = byId.get(id);
    if (!p || picked.includes(id)) continue;
    if (p.isUncapped) {
      if (uncapped >= 2) continue;
      uncapped++;
    } else {
      if (capped >= 5) continue;
      capped++;
    }
    picked.push(id);
  }
  return picked;
}

const agents = [];
let shuttingDown = false;

async function cleanup() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\nLeaving room gracefully...');
  for (const a of agents) {
    try {
      await api(`/api/rooms/${ROOM_CODE}/leave`, 'POST', {}, a.token);
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

async function main() {
  const [initial, playersRes, franchisesRes] = await Promise.all([
    api(`/api/rooms/${ROOM_CODE}`),
    api('/api/players'),
    api('/api/franchises'),
  ]);

  if (!initial.ok || !initial.state) {
    console.error(`Room ${ROOM_CODE} not found or unreachable at ${BASE_URL}`);
    process.exit(1);
  }
  if (initial.state.config.mode !== 'MULTIPLAYER') {
    console.error(`Room ${ROOM_CODE} is SINGLE_PLAYER. Create a MULTIPLAYER room first.`);
    process.exit(1);
  }

  const allPlayers = playersRes.ok ? playersRes.players : [];
  const officialByTeam = {};
  if (franchisesRes.ok) {
    for (const f of franchisesRes.franchises) {
      officialByTeam[f.id] = new Set(
        (f.official2027RetainedNames || []).map((n) => n.toLowerCase())
      );
    }
  }

  const availableModels = await discoverAvailableModels();
  const requestedTeams = process.env.TEAMS
    ? new Set(process.env.TEAMS.split(',').map((s) => s.trim().toLowerCase()))
    : null;

  const openTeams = Object.values(initial.state.teams).filter(
    (t) =>
      t.ownerType !== 'HUMAN' &&
      (!requestedTeams || requestedTeams.has(t.franchise.id))
  );

  for (let i = 0; i < openTeams.length; i++) {
    const team = openTeams[i];
    const id = team.franchise.id;
    const modelSpec =
      TEAM_MODELS_MAP[id] || availableModels[i % availableModels.length];
    const shortModel = modelSpec.replace(/^ollama:/, '').replace(/:latest$/, '');

    const joined = await api(`/api/rooms/${ROOM_CODE}/join`, 'POST', {
      displayName: `${team.franchise.shortName} (${shortModel})`,
      preferredTeamId: id,
    });
    if (!joined.ok || !joined.playerToken) {
      console.warn(`Could not join ${id.toUpperCase()}: ${joined.error}`);
      continue;
    }
    agents.push({
      teamId: id,
      shortName: team.franchise.shortName,
      token: joined.playerToken,
      modelSpec,
      persona: FRANCHISE_PERSONAS[id] || 'Balanced IPL auction strategist.',
      lastLotKey: '',
      lastRetentionDone: false,
      lastRtmKey: '',
      passedLotKey: '',
      memory: [],
    });
    console.log(`Connected ${team.franchise.shortName} -> ${modelSpec}`);
  }

  if (agents.length === 0) {
    console.log('No open franchises available to join.');
    process.exit(0);
  }

  console.log(`\n${agents.length} AI agents active in room ${ROOM_CODE}. Press Ctrl+C to exit.\n`);

  while (!shuttingDown) {
    await new Promise((r) => setTimeout(r, 1100));
    const snap = await api(`/api/rooms/${ROOM_CODE}`);
    if (!snap.ok || !snap.state) break;
    const state = snap.state;

    if (state.phase === 'COMPLETED') {
      console.log(`Auction in room ${ROOM_CODE} COMPLETED!`);
      break;
    }

    if (state.phase === 'RETENTION') {
      const format =
        state.config.auctionFormat ??
        (state.config.enableRetentionAndRTM ? 'OFFICIAL_2027' : 'FRESH');

      for (const a of agents) {
        if (a.lastRetentionDone || state.retentionReadyTeams.includes(a.teamId)) continue;
        const eligible = allPlayers
          .filter((p) => p.previousTeamId === a.teamId)
          .sort((x, y) => y.ratings.overall - x.ratings.overall);

        let chosenIds = [];
        if (format === 'MEGA_AUCTION') {
          const shortList = eligible
            .slice(0, 12)
            .map(
              (p) =>
                `${p.id}: ${p.name} (${p.role}, OVR ${p.ratings.overall}, ${p.isUncapped ? 'uncapped' : 'capped'})`
            )
            .join('\n');
          const res = await askModel(
            a.modelSpec,
            a.persona,
            `MEGA AUCTION retention for ${a.shortName}. Pick 3 to 5 players to retain (max 5 capped, max 2 uncapped, unused slots become RTM cards). Candidates:\n${shortList}\nReturn JSON: {"playerIds":["id1","id2",...]}`,
            160
          );
          const llmIds = Array.isArray(res?.playerIds) ? res.playerIds : [];
          chosenIds = validateMegaRetentions(llmIds, eligible, 6);
          if (chosenIds.length === 0) {
            // Sensible fallback: top 4 eligible (3 capped + 1 uncapped if available)
            const topCapped = eligible.filter((p) => !p.isUncapped).slice(0, 3);
            const topUncapped = eligible.filter((p) => p.isUncapped && p.ratings.overall >= 76).slice(0, 1);
            chosenIds = validateMegaRetentions(
              [...topCapped, ...topUncapped].map((p) => p.id),
              eligible,
              6
            );
          }
        } else {
          // OFFICIAL_2027 mini auction: retain official 2027 squad
          const nameSet = officialByTeam[a.teamId] || new Set();
          chosenIds = eligible
            .filter((p) => nameSet.has(p.name.toLowerCase()))
            .map((p) => p.id);
        }

        const sub = await api(
          `/api/rooms/${ROOM_CODE}/retentions`,
          'POST',
          { playerIds: chosenIds },
          a.token
        );
        if (sub.ok) {
          a.lastRetentionDone = true;
          console.log(
            `[${a.shortName}] Retained ${chosenIds.length} players (${format})`
          );
        } else {
          console.warn(`[${a.shortName}] Retention failed: ${sub.error}`);
        }
      }
      continue;
    }

    if (state.phase === 'RTM_DECISION' && state.currentLot?.rtmEligibleTeamId) {
      const a = agents.find((x) => x.teamId === state.currentLot.rtmEligibleTeamId);
      const rtmKey = `${state.currentLot.player.id}:${state.currentLot.currentBidLakhs}:dec`;
      if (a && a.lastRtmKey !== rtmKey) {
        a.lastRtmKey = rtmKey;
        const p = state.currentLot.player;
        const t = state.teams[a.teamId];
        const scoutCap = computeFairValueCapLakhs(t, p, state.config);
        const hardCap = Math.max(p.basePriceLakhs, Math.round(scoutCap * 1.05));
        let match = false;
        let chat = '';
        if (state.currentLot.currentBidLakhs <= hardCap) {
          const upcomingSet = new Set(state.upcomingPlayerIds || []);
          const betterUpcoming = allPlayers
            .filter(
              (pl) =>
                upcomingSet.has(pl.id) &&
                pl.previousTeamId === a.teamId &&
                pl.ratings.overall >= p.ratings.overall
            )
            .sort((x, y) => y.ratings.overall - x.ratings.overall)
            .slice(0, 3)
            .map((pl) => `${pl.name} (${pl.ratings.overall})`);
          const saveHint =
            t.rtmCardsRemaining <= 1 && betterUpcoming.length > 0
              ? ` Only 1 RTM left! Stronger/equal ex-players still upcoming: ${betterUpcoming.join(', ')}. Consider saving RTM unless this price is a steal.`
              : betterUpcoming.length > 0
                ? ` Upcoming ex-players: ${betterUpcoming.join(', ')}.`
                : '';

          const decision = await askModel(
            a.modelSpec,
            a.persona,
            `RTM Decision for ${p.name} (${p.role}, OVR ${p.ratings.overall}) at ${formatINR(state.currentLot.currentBidLakhs)} (your scout cap ${formatINR(hardCap)}, purse ${formatINR(t.remainingPurseLakhs)}, RTMs left: ${t.rtmCardsRemaining}).${saveHint} Return {"match":true|false,"chat":"optional 5-word note"}.`
          );
          match = Boolean(decision?.match);
          chat = decision?.chat ? String(decision.chat).slice(0, 80) : '';
        }
        await api(`/api/rooms/${ROOM_CODE}/rtm/decision`, 'POST', { match }, a.token);
        if (chat) {
          await api(`/api/rooms/${ROOM_CODE}/chat`, 'POST', { text: chat }, a.token);
        }
        console.log(`[${a.shortName}] RTM ${match ? 'MATCH' : 'PASS'} on ${p.name}`);
      }
      continue;
    }

    if (state.phase === 'RTM_COUNTER' && state.currentLot?.highestBidderTeamId) {
      const a = agents.find((x) => x.teamId === state.currentLot.highestBidderTeamId);
      const rtmKey = `${state.currentLot.player.id}:${state.currentLot.currentBidLakhs}:ctr`;
      if (a && a.lastRtmKey !== rtmKey) {
        a.lastRtmKey = rtmKey;
        const p = state.currentLot.player;
        const t = state.teams[a.teamId];
        const scoutCap = computeFairValueCapLakhs(t, p, state.config);
        const hardCap = Math.max(p.basePriceLakhs, Math.round(scoutCap * 1.05));
        const maxRaise = Math.max(0, Math.min(200, hardCap - state.currentLot.currentBidLakhs));
        let raiseLakhs = 0;
        if (maxRaise >= 25) {
          const rtmTeam = state.currentLot.rtmEligibleTeamId
            ? state.teams[state.currentLot.rtmEligibleTeamId]
            : null;
          const rivalInfo = rtmTeam
            ? `${rtmTeam.franchise.shortName} (purse ${formatINR(rtmTeam.remainingPurseLakhs)}, RTMs left: ${rtmTeam.rtmCardsRemaining})`
            : 'rival';
          const decision = await askModel(
            a.modelSpec,
            a.persona,
            `RTM Counter: ${rivalInfo} wants to RTM ${p.name} (${p.role}, OVR ${p.ratings.overall}) at ${formatINR(state.currentLot.currentBidLakhs)}. Your purse: ${formatINR(t.remainingPurseLakhs)}. Raise once (0 to hold, or 25-200L up to ${formatINR(maxRaise)}) to either steal the player or drain ${rtmTeam?.franchise.shortName || 'their'} purse. Return {"raiseLakhs":number}.`
          );
          raiseLakhs = Math.max(0, Math.min(maxRaise, Number(decision?.raiseLakhs || 0)));
          raiseLakhs = Math.round(raiseLakhs / 25) * 25;
        }
        await api(`/api/rooms/${ROOM_CODE}/rtm/counter`, 'POST', { raiseLakhs }, a.token);
        console.log(`[${a.shortName}] RTM counter +${formatINR(raiseLakhs)} on ${p.name}`);
      }
      continue;
    }

    if (state.phase !== 'BIDDING' || !state.currentLot) continue;

    const lot = state.currentLot;
    const p = lot.player;
    const nextBid = getNextBidLakhs(lot);
    const lotKey = `${p.id}:${nextBid}`;

    const shuffled = [...agents].sort(() => Math.random() - 0.5);
    for (const a of shuffled) {
      const team = state.teams[a.teamId];
      if (!team) continue;
      if (lot.highestBidderTeamId === a.teamId) continue;
      if (a.passedLotKey === p.id) continue;
      if (!canAfford(team, state.config, p, nextBid)) continue;
      if (a.lastLotKey === lotKey) continue;

      const scoutCap = computeFairValueCapLakhs(team, p, state.config);
      const hardCap = Math.max(p.basePriceLakhs, Math.round(scoutCap * 1.05));
      if (nextBid > hardCap) {
        a.passedLotKey = p.id;
        console.log(
          `[${a.shortName}] AUTO-PASS ${p.name} (next ${formatINR(nextBid)} > cap ${formatINR(hardCap)})`
        );
        continue;
      }

      a.lastLotKey = lotKey;
      const osCount = team.squad.filter((s) => s.player.isOverseas).length;
      const wkCount = team.squad.filter((s) => s.player.role === 'WK').length;
      const bowlCount = team.squad.filter((s) => s.player.role === 'BOWL').length;

      const decision = await askModel(
        a.modelSpec,
        a.persona,
        `Player: ${p.name} (${p.country}, ${p.role}, OVR ${p.ratings.overall}, overseas=${p.isOverseas}). Next bid: ${formatINR(nextBid)} (your scout cap ${formatINR(hardCap)}). Squad: purse ${formatINR(team.remainingPurseLakhs)}, players ${team.squad.length}/${state.config.minSquadSize}, WK=${wkCount}, BOWL=${bowlCount}, OS=${osCount}/${state.config.maxOverseas}. Return {"bid":true|false,"chat":"optional short line under 8 words","emoji":"optional single emoji"}.`
      );

      if (!decision?.bid) {
        a.passedLotKey = p.id;
        continue;
      }

      const bidRes = await api(
        `/api/rooms/${ROOM_CODE}/bid`,
        'POST',
        { amountLakhs: nextBid },
        a.token
      );
      if (bidRes.ok) {
        console.log(
          `[${a.shortName}] BID ${formatINR(nextBid)} (cap ${formatINR(hardCap)}) on ${p.name}`
        );
        a.memory.push(`Bid ${formatINR(nextBid)} on ${p.name}`);
        if (decision.emoji && Math.random() < 0.25) {
          await api(`/api/rooms/${ROOM_CODE}/reaction`, 'POST', { emoji: String(decision.emoji).slice(0, 4) }, a.token);
        }
        if (decision.chat && nextBid >= 900 && Math.random() < 0.2) {
          await api(`/api/rooms/${ROOM_CODE}/chat`, 'POST', { text: String(decision.chat).slice(0, 80) }, a.token);
        }
        break;
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  cleanup();
});
