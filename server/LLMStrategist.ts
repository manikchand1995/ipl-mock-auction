import { Player, RoomConfig, TeamState } from '../shared/types';

export interface TeamLotDecision {
  multiplier: number; // 0.65 to 1.45
  reason?: string;
}

export interface LotStrategyResult {
  provider: string;
  decisions: Record<string, TeamLotDecision>;
}

const OLLAMA_BASE = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
let cachedOllamaModel: string | null | undefined = undefined;
let cachedOllamaAt = 0;

async function resolveOllamaModel(): Promise<string | null> {
  if (process.env.OLLAMA_MODEL) return process.env.OLLAMA_MODEL;
  if (cachedOllamaModel !== undefined && Date.now() - cachedOllamaAt < 60_000) {
    return cachedOllamaModel;
  }
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/tags`, {
      signal: AbortSignal.timeout(800),
    });
    cachedOllamaAt = Date.now();
    if (!res.ok) {
      cachedOllamaModel = null;
      return null;
    }
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    const first = data.models?.[0]?.name ?? null;
    if (first && cachedOllamaModel !== first) {
      console.log(`[LLMStrategist] Ollama model detected: ${first}`);
    }
    cachedOllamaModel = first;
    return first;
  } catch {
    cachedOllamaAt = Date.now();
    cachedOllamaModel = null;
    return null;
  }
}

function buildPrompt(player: Player, aiTeams: TeamState[], config: RoomConfig): string {
  const validCodes = aiTeams.map((t) => t.franchise.id.toLowerCase()).join(', ');
  const teamSummaries = aiTeams.map((t) => {
    const wks = t.squad.filter((s) => s.player.role === 'WK').length;
    const bowls = t.squad.filter((s) => s.player.role === 'BOWL').length;
    const ars = t.squad.filter((s) => s.player.role === 'AR').length;
    const os = t.squad.filter((s) => s.player.isOverseas).length;
    return `${t.franchise.id.toLowerCase()}: purse=${t.remainingPurseLakhs}L, squad=${t.squad.length}/${config.minSquadSize}, WK=${wks}, BOWL=${bowls}, AR=${ars}, OS=${os}/${config.maxOverseas}, style=${t.aiPersonality}`;
  });

  return [
    `IPL Auction Scout: Evaluate ${player.name} (${player.country}, ${player.role}, ${player.playingRole ?? player.role}, OVR ${player.ratings.overall}, BAT ${player.ratings.batting}, BOWL ${player.ratings.bowling}, base=${player.basePriceLakhs}L, overseas=${player.isOverseas}).`,
    `Franchises:\n${teamSummaries.join('\n')}`,
    `Pick ONLY 2 or 3 team codes from [${validCodes}] that most strongly want (1.15..1.40) or avoid (0.70..0.85) ${player.name}. Return ONLY a JSON object keyed by those exact lowercase team codes, e.g. {"csk":{"multiplier":1.28,"reason":"Needs death-over pace"},"mi":{"multiplier":0.75,"reason":"Overseas quota nearly full"}}. Keep reason 5-9 words.`,
  ].join('\n\n');
}

function parseStrategyJson(
  raw: string,
  validTeamIds: Set<string>
): Record<string, TeamLotDecision> {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return {};
  const parsed = JSON.parse(match[0]) as Record<string, unknown>;
  const container =
    (parsed.teams as Record<string, unknown>) ||
    (parsed.decisions as Record<string, unknown>) ||
    parsed;
  const out: Record<string, TeamLotDecision> = {};
  for (const [k, v] of Object.entries(container)) {
    const id = k.toLowerCase().trim();
    if (!validTeamIds.has(id)) continue;
    if (!v || typeof v !== 'object') continue;
    const obj = v as { multiplier?: number; reason?: string };
    const m = Number(obj.multiplier);
    if (!Number.isFinite(m)) continue;
    out[id] = {
      multiplier: Math.max(0.65, Math.min(1.45, m)),
      reason:
        typeof obj.reason === 'string' ? obj.reason.slice(0, 90) : undefined,
    };
  }
  return out;
}

export async function evaluateLotWithLLM(
  player: Player,
  aiTeams: TeamState[],
  config: RoomConfig
): Promise<LotStrategyResult | null> {
  if (aiTeams.length === 0) return null;
  if (
    process.env.NODE_ENV === 'test' ||
    process.env.npm_lifecycle_event === 'test'
  ) {
    return null;
  }
  if (process.env.ENABLE_LLM_AI === 'false') return null;

  const validTeamIds = new Set(aiTeams.map((t) => t.franchise.id.toLowerCase()));
  const prompt = buildPrompt(player, aiTeams, config);

  // 1. Local Ollama (zero-key local inference)
  const ollamaModel = await resolveOllamaModel();
  if (ollamaModel) {
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel,
          stream: false,
          format: 'json',
          keep_alive: '10m',
          options: { num_predict: 260, temperature: 0.3 },
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = (await res.json()) as { message?: { content?: string } };
        const decisions = parseStrategyJson(
          data.message?.content || '',
          validTeamIds
        );
        if (Object.keys(decisions).length > 0) {
          return { provider: `ollama:${ollamaModel}`, decisions };
        }
      }
    } catch (err) {
      console.warn('[LLMStrategist] Ollama request failed:', (err as Error)?.message);
    }
  }

  // 2. Groq Free Tier
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const decisions = parseStrategyJson(
          data.choices?.[0]?.message?.content || '',
          validTeamIds
        );
        if (Object.keys(decisions).length > 0) {
          return { provider: `groq:${model}`, decisions };
        }
      }
    } catch {
      // Fall through
    }
  }

  // 3. Google Gemini Free Tier
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(2200),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const decisions = parseStrategyJson(text, validTeamIds);
        if (Object.keys(decisions).length > 0) {
          return { provider: `gemini:${model}`, decisions };
        }
      }
    } catch {
      // Fall through
    }
  }

  return null;
}
