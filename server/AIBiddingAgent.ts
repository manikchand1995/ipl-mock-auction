import { getMaxAllowedBidLakhs, validateBid } from '../shared/rules';
import { Player, RoomConfig, TeamState } from '../shared/types';

/**
 * Computes a dynamic maximum price (in Lakhs) that an AI franchise
 * is willing to pay for `player`, considering ratings, role needs,
 * personality, difficulty, and remaining purse per slot.
 */
export function computeAIMaxValuationLakhs(
  team: TeamState,
  player: Player,
  config: RoomConfig,
  llmMultiplier = 1.0
): number {
  const maxLegal = getMaxAllowedBidLakhs(team, config);
  if (maxLegal < player.basePriceLakhs) return 0;

  // Monotonic valuation curve from player overall rating:
  // 70 -> 45L, 77 -> 150L, 78 -> 165L, 83 -> 450L, 88 -> 900L, 93 -> 1450L, 97 -> 2010L
  const rating = player.ratings.overall;
  let fairValue = player.basePriceLakhs;
  if (rating >= 93) fairValue = 1450 + (rating - 93) * 140;
  else if (rating >= 88) fairValue = 900 + (rating - 88) * 110;
  else if (rating >= 83) fairValue = 450 + (rating - 83) * 90;
  else if (rating >= 78) fairValue = 165 + (rating - 78) * 57;
  else fairValue = Math.max(30, 45 + (rating - 70) * 15);

  // Role & bowling-type counts
  const wkCount = team.squad.filter((s) => s.player.role === 'WK').length;
  const bowlCount = team.squad.filter((s) => s.player.role === 'BOWL').length;
  const arCount = team.squad.filter((s) => s.player.role === 'AR').length;
  const batCount = team.squad.filter((s) => s.player.role === 'BAT').length;
  const openerCount = team.squad.filter(
    (s) => s.player.playingRole === 'OPENER'
  ).length;

  const isSpinnerRole = (p: Player) => {
    if (p.playingRole === 'SPIN_BOWL' || p.playingRole === 'SPIN_AR') return true;
    const s = p.bowlingStyle.toLowerCase();
    return s.includes('break') || s.includes('orthodox') || s.includes('spin');
  };
  const isPacerRole = (p: Player) => {
    if (p.playingRole === 'PACE_BOWL' || p.playingRole === 'PACE_AR') return true;
    const s = p.bowlingStyle.toLowerCase();
    return s.includes('fast') || s.includes('medium');
  };

  const spinnerCount = team.squad.filter((s) => isSpinnerRole(s.player)).length;
  const pacerCount = team.squad.filter((s) => isPacerRole(s.player)).length;

  let roleMultiplier = 1.0;
  if (player.role === 'WK') {
    if (wkCount === 0) roleMultiplier = 1.35;
    else if (wkCount >= 3) roleMultiplier = 0.5;
  } else if (player.role === 'BOWL') {
    if (bowlCount < 5) roleMultiplier = 1.32;
    else if (bowlCount >= 8) roleMultiplier = 0.6;
  } else if (player.role === 'AR') {
    if (arCount < 3) roleMultiplier = 1.22;
    else if (arCount >= 5) roleMultiplier = 0.65;
  } else if (player.role === 'BAT') {
    if (batCount < 4) roleMultiplier = 1.18;
    else if (batCount >= 7) roleMultiplier = 0.55;
  }

  if (player.playingRole === 'OPENER' && openerCount >= 4) {
    roleMultiplier *= 0.6;
  }

  // Home ground pitch fit + realistic pace/spin squad balance
  const pitchType = team.franchise.homeGround.pitchType;
  const playerIsSpinner = isSpinnerRole(player);
  const playerIsPacer = isPacerRole(player);

  let homeFitMultiplier = 1.0;
  if (playerIsSpinner) {
    if (spinnerCount >= 6) {
      homeFitMultiplier = 0.25; // Never hoard 7+ spinners
    } else if (spinnerCount >= 5) {
      homeFitMultiplier = 0.55;
    } else if (pitchType === 'SPIN_FRIENDLY' && spinnerCount < 4) {
      homeFitMultiplier = 1.28;
    } else if (spinnerCount < 3) {
      homeFitMultiplier = 1.22; // Every IPL squad needs 3-4 spinners
    }
  } else if (playerIsPacer) {
    if (pacerCount < 4) {
      homeFitMultiplier = 1.20; // Every IPL squad needs at least 4-5 pacers
    } else if (pacerCount >= 7) {
      homeFitMultiplier = 0.55;
    } else if (pitchType === 'PACE_BOUNCE' && player.ratings.bowling >= 75 && pacerCount < 6) {
      homeFitMultiplier = 1.16;
    }
  } else if (
    pitchType === 'BATTING_PARADISE' &&
    player.ratings.batting >= 84 &&
    (player.role === 'BAT' || player.role === 'WK' || player.role === 'AR')
  ) {
    homeFitMultiplier = 1.12;
  }

  // Purse pacing: scale by remaining purse per slot so cash-strapped teams drop out early
  const slotsLeft = Math.max(1, config.minSquadSize - team.squad.length);
  const avgPursePerSlot = team.remainingPurseLakhs / slotsLeft;
  const purseFactor = Math.min(1.4, Math.max(0.52, avgPursePerSlot / 650));

  // Real-time IPL scarcity: capped Indian core commands a premium; overseas slots taper as quota fills
  const overseasCount = team.squad.filter((s) => s.player.isOverseas).length;
  const osPureSpinner =
    player.isOverseas && player.role === 'BOWL' && playerIsSpinner && rating < 90;
  let marketScarcityMultiplier = 1.0;
  if (!player.isOverseas) {
    if (!player.isUncapped && rating >= 82) {
      marketScarcityMultiplier =
        player.role === 'BOWL' || player.role === 'WK' || player.role === 'AR'
          ? 1.24
          : 1.16;
    } else if (player.isUncapped && rating >= 80) {
      marketScarcityMultiplier = 1.18; // Breakout uncapped Indian stars draw heavy bidding
    }
  } else {
    if (overseasCount >= 7) marketScarcityMultiplier = 0.45;
    else if (overseasCount >= 6) marketScarcityMultiplier = 0.68;
    else if (overseasCount >= 5) marketScarcityMultiplier = 0.86;
    if (osPureSpinner) marketScarcityMultiplier *= 0.52;
  }

  // Mini-auction marquee demand: flush teams bid aggressively for scarce top unretained stars
  const isMiniAuction =
    (config.auctionFormat ??
      (config.enableRetentionAndRTM ? 'OFFICIAL_2027' : 'FRESH')) ===
    'OFFICIAL_2027';
  const marqueeBoost =
    isMiniAuction && avgPursePerSlot >= 800 && rating >= 86 && !osPureSpinner
      ? 1.22
      : 1.0;

  // Distinct personality multipliers so some AI bots build powerhouses and others gamble/underbid
  let personalityMultiplier = 1.0;
  if (team.aiPersonality === 'aggressive') personalityMultiplier = 1.24;
  else if (team.aiPersonality === 'value_hunter') {
    personalityMultiplier = avgPursePerSlot > 850 ? 1.04 : 0.82;
  } else if (team.aiPersonality === 'star_chaser') {
    personalityMultiplier = rating >= 88 ? 1.32 : 0.8;
  }

  // Difficulty multiplier
  const difficultyMultiplier =
    config.aiDifficulty === 'SHARK'
      ? 1.12
      : config.aiDifficulty === 'CASUAL'
      ? 0.84
      : 1.0;

  // Small deterministic-ish jitter per player+team so AI doesn't always bid identically
  const seed =
    (team.franchise.id.charCodeAt(0) * 31 + player.id.charCodeAt(player.id.length - 1) * 17) %
    21;
  const jitter = 0.9 + seed * 0.01; // 0.90 to 1.10

  let valuation = Math.round(
    fairValue *
      roleMultiplier *
      homeFitMultiplier *
      marketScarcityMultiplier *
      marqueeBoost *
      personalityMultiplier *
      difficultyMultiplier *
      purseFactor *
      jitter *
      Math.max(0.65, Math.min(1.45, llmMultiplier))
  );

  // Prevent high-base, low-OVR (<81) overseas players from being overbid above base price
  if (player.isOverseas && rating < 81 && player.basePriceLakhs >= 150) {
    valuation = overseasCount >= 5 ? 0 : Math.min(valuation, player.basePriceLakhs + 25);
  }
  // Cap pure overseas spinners (<90 OVR) realistically (~₹6 Cr max)
  if (osPureSpinner) {
    valuation = Math.min(valuation, 600);
  }
  // Global IPL realism ceiling: never value a single player above ₹28 Cr
  valuation = Math.min(valuation, 2800);

  // Round to nearest 5L
  const rounded = Math.round(valuation / 5) * 5;
  return Math.min(maxLegal, Math.max(0, rounded));
}

export function shouldAIBid(
  team: TeamState,
  player: Player,
  nextBidLakhs: number,
  highestBidderTeamId: string | null,
  config: RoomConfig,
  llmMultiplier = 1.0
): boolean {
  if (team.ownerType !== 'AI') return false;
  const check = validateBid(team, player, nextBidLakhs, highestBidderTeamId, config);
  if (!check.valid) return false;

  const maxVal = computeAIMaxValuationLakhs(team, player, config, llmMultiplier);
  return nextBidLakhs <= maxVal;
}

export function shouldAIUseRTM(
  team: TeamState,
  player: Player,
  finalOfferLakhs: number,
  config: RoomConfig
): boolean {
  if (team.ownerType !== 'AI') return false;
  if (team.rtmCardsRemaining <= 0) return false;
  const check = validateBid(team, player, finalOfferLakhs, null, config);
  if (!check.valid) return false;

  const maxVal = computeAIMaxValuationLakhs(team, player, config);
  return finalOfferLakhs <= Math.round(maxVal * 1.08);
}
