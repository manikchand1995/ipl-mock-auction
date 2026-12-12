/**
 * Zero-dependency stdio MCP bridge for desktop clients (Claude Desktop, Cursor, Antigravity).
 * Forwards newline-delimited JSON-RPC 2.0 requests to the running server's POST /mcp endpoint.
 *
 * Usage:
 *   IPL_AUCTION_URL=http://localhost:4000 node dist/server/mcp-stdio.js
 */
import readline from 'readline';

const BASE_URL = (process.env.IPL_AUCTION_URL || 'http://localhost:4000').replace(
  /\/+$/,
  ''
);

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const res = await fetch(`${BASE_URL}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: trimmed,
    });
    if (res.status === 204) return;
    const text = await res.text();
    if (text) process.stdout.write(`${text}\n`);
  } catch (err) {
    let id: unknown = null;
    try {
      id = JSON.parse(trimmed)?.id ?? null;
    } catch {
      // ignore parse failure
    }
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: {
          code: -32000,
          message: (err as Error)?.message || 'Failed to reach IPL Auction MCP server',
        },
      })}\n`
    );
  }
});
