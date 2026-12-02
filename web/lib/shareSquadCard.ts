import { formatINR } from '@shared/rules';
import {
  SeasonSimulationResult,
  TeamGrade,
  TeamState,
} from '@shared/types';

interface ShareSquadCardParams {
  team: TeamState;
  grade: TeamGrade;
  seasonResult?: SeasonSimulationResult | null;
  captainId?: string | null;
  viceCaptainId?: string | null;
  wicketkeeperId?: string | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function getSeasonSummary(
  teamId: string,
  seasonResult?: SeasonSimulationResult | null
): string | null {
  if (!seasonResult) return null;
  if (seasonResult.championTeamId === teamId) {
    return 'SEASON SIM: IPL CHAMPIONS';
  }
  if (seasonResult.runnerUpTeamId === teamId) {
    return 'SEASON SIM: RUNNER-UP';
  }
  const idx = seasonResult.standings.findIndex((s) => s.teamId === teamId);
  if (idx === -1) return null;
  const row = seasonResult.standings[idx];
  return `SEASON SIM: #${idx + 1} (${row.won}W-${row.lost}L, NRR ${row.nrr >= 0 ? '+' : ''}${row.nrr.toFixed(2)})`;
}

/**
 * Renders a 1080x1350 PNG squad poster and shares via Web Share API (if supported) or downloads it.
 */
export async function shareOrDownloadSquadCard({
  team,
  grade,
  seasonResult,
  captainId,
  viceCaptainId,
  wicketkeeperId,
}: ShareSquadCardParams): Promise<'shared' | 'downloaded'> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const accent = team.franchise.primaryColor || '#f59e0b';

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#070b14');
  bg.addColorStop(0.55, '#0f172a');
  bg.addColorStop(1, '#070b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Top accent stripe
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 12);

  // Header card
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 48, 44, width - 96, 196, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('IPL 2027 MOCK AUCTION • POSSIBLE XII', 82, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  ctx.fillText(team.franchise.name, 82, 150);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${team.squad.length} Players • ${formatINR(team.remainingPurseLakhs)} Purse Left • ${team.franchise.homeGround.pitchLabel}`,
    82,
    198
  );

  // Grade pill
  drawRoundedRect(ctx, width - 250, 74, 168, 136, 20);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.textAlign = 'center';
  ctx.font = '900 62px system-ui, -apple-system, sans-serif';
  ctx.fillText(grade.grade, width - 166, 148);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${grade.overallScore}/100`, width - 166, 188);
  ctx.textAlign = 'left';

  // Optional Season Sim / Best Buy Strip
  let listTop = 264;
  const seasonText = getSeasonSummary(team.franchise.id, seasonResult);
  const bestBuyText = grade.bestValueBuy
    ? `BEST VALUE: ${grade.bestValueBuy.player.name} (${formatINR(grade.bestValueBuy.priceLakhs)})`
    : null;

  if (seasonText || bestBuyText) {
    drawRoundedRect(ctx, 48, listTop, width - 96, 62, 16);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    const banner = [seasonText, bestBuyText].filter(Boolean).join('   •   ');
    ctx.fillText(banner, 76, listTop + 39);
    listTop += 84;
  }

  // Playing XII Rows
  const slots = [
    ...grade.playingXI.map((item, i) => ({
      num: String(i + 1),
      item,
      isImp: false,
    })),
    ...(grade.impactPlayer
      ? [{ num: 'IMP', item: grade.impactPlayer, isImp: true }]
      : []),
  ];

  const rowH = Math.min(72, Math.floor((height - listTop - 110) / Math.max(1, slots.length)) - 6);
  slots.forEach(({ num, item, isImp }, idx) => {
    const y = listTop + idx * (rowH + 8);
    drawRoundedRect(ctx, 48, y, width - 96, rowH, 14);
    ctx.fillStyle = isImp
      ? 'rgba(14, 165, 233, 0.14)'
      : 'rgba(15, 23, 42, 0.88)';
    ctx.fill();
    ctx.strokeStyle = isImp
      ? 'rgba(56, 189, 248, 0.45)'
      : 'rgba(51, 65, 85, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Slot badge
    ctx.fillStyle = isImp ? '#38bdf8' : '#fbbf24';
    ctx.font = '800 20px monospace';
    ctx.fillText(num.padStart(2, ' '), 74, y + rowH / 2 + 7);

    // Player name + tags
    const tags: string[] = [];
    if (item.player.id === captainId) tags.push('C');
    if (item.player.id === viceCaptainId) tags.push('VC');
    if (item.player.id === wicketkeeperId) tags.push('WK');
    if (item.player.isOverseas) tags.push('OS');

    const label =
      tags.length > 0
        ? `${item.player.name}  [${tags.join(' • ')}]`
        : item.player.name;

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(label, 148, y + rowH / 2 + 8);

    // Price right-aligned
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'right';
    ctx.font = '700 22px monospace';
    ctx.fillText(formatINR(item.priceLakhs), width - 76, y + rowH / 2 + 8);
    ctx.textAlign = 'left';
  });

  // Footer CTA
  const origin =
    typeof window !== 'undefined' ? window.location.host : 'ipl-mock-auction';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Play free & challenge friends • ${origin}`, 48, height - 40);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Failed to export PNG');

  const filename = `ipl-squad-${team.franchise.shortName.toLowerCase()}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `${team.franchise.name} — IPL 2027 Possible XII (Grade ${grade.grade})`,
        text: `Check out my ${team.franchise.shortName} squad (Grade ${grade.grade}, ${grade.overallScore}/100) in IPL Live Auction Simulator!`,
        files: [file],
      });
      return 'shared';
    } catch {
      // User dismissed or share unsupported; fall back to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
