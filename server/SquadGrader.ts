import {
  CAPTAINCY_PEDIGREE,
  IPL_2027_CAPTAINS,
  IPL_2027_VICE_CAPTAINS,
} from '../shared/constants';
import { sortPlayingXIByOrder } from '../shared/rules';
import { AcquiredPlayer, TeamGrade, TeamState } from '../shared/types';

function computeGradeLetter(score: number): TeamGrade['grade'] {
  if (score >= 90) return 'S';
  if (score >= 84) return 'A+';
  if (score >= 78) return 'A';
  if (score >= 70) return 'B+';
  if (score >= 62) return 'B';
  return 'C';
}

/**
 * Selects an optimal Playing XI (max 4 overseas, at least 1 WK) + 1 Impact Player
 * and computes batting, bowling, balance, and overall squad grades.
 */
export function gradeTeamSquad(team: TeamState): TeamGrade {
  const sorted = [...team.squad].sort(
    (a, b) => b.player.ratings.overall - a.player.ratings.overall
  );

  const playingXI: AcquiredPlayer[] = [];
  let overseasInXI = 0;

  const canAddToXI = (item: AcquiredPlayer): boolean => {
    if (playingXI.length >= 11) return false;
    if (playingXI.some((p) => p.player.id === item.player.id)) return false;
    if (item.player.isOverseas && overseasInXI >= 4) return false;
    return true;
  };

  const addToXI = (item: AcquiredPlayer | undefined) => {
    if (!item || !canAddToXI(item)) return;
    playingXI.push(item);
    if (item.player.isOverseas) overseasInXI++;
  };

  // 1. Ensure at least 1 Wicketkeeper
  addToXI(sorted.find((item) => item.player.role === 'WK' && canAddToXI(item)));

  // 2. Ensure core bowling attack: at least 2 Pacers + 2 Spinners (3 on spin-friendly) + 2 ARs
  const targetSpinners =
    team.franchise.homeGround.pitchType === 'SPIN_FRIENDLY' ? 3 : 2;
  for (const item of sorted) {
    if (
      playingXI.filter(
        (p) =>
          p.player.playingRole === 'PACE_BOWL' ||
          p.player.playingRole === 'PACE_AR'
      ).length >= 2
    ) {
      break;
    }
    if (
      item.player.playingRole === 'PACE_BOWL' ||
      item.player.playingRole === 'PACE_AR'
    ) {
      addToXI(item);
    }
  }
  for (const item of sorted) {
    if (
      playingXI.filter(
        (p) =>
          p.player.playingRole === 'SPIN_BOWL' ||
          p.player.playingRole === 'SPIN_AR'
      ).length >= targetSpinners
    ) {
      break;
    }
    if (
      item.player.playingRole === 'SPIN_BOWL' ||
      item.player.playingRole === 'SPIN_AR'
    ) {
      addToXI(item);
    }
  }
  for (const item of sorted) {
    if (playingXI.filter((p) => p.player.role === 'AR').length >= 2) break;
    if (item.player.role === 'AR') addToXI(item);
  }

  // 3. Ensure 2 specialist Openers + core batting lineup
  for (const item of sorted) {
    if (playingXI.filter((p) => p.player.playingRole === 'OPENER').length >= 2)
      break;
    if (item.player.playingRole === 'OPENER') addToXI(item);
  }
  for (const item of sorted) {
    if (playingXI.filter((p) => p.player.role === 'BAT').length >= 4) break;
    if (item.player.role === 'BAT') addToXI(item);
  }

  // 4. Ensure at least 5 total bowling options (BOWL + AR) before filling best remaining
  for (const item of sorted) {
    if (
      playingXI.filter((p) => p.player.role === 'BOWL' || p.player.role === 'AR')
        .length >= 5
    ) {
      break;
    }
    if (item.player.role === 'BOWL' || item.player.role === 'AR') addToXI(item);
  }

  // 5. Fill remaining XI slots by highest overall rating respecting max 4 overseas
  for (const item of sorted) {
    if (playingXI.length >= 11) break;
    addToXI(item);
  }

  // 6. Sort Playing XI by playingRole batting order (Opener -> Top Order -> Middle -> Finisher -> AR -> Bowler)
  const orderedXI = sortPlayingXIByOrder(playingXI);
  playingXI.splice(0, playingXI.length, ...orderedXI);

  // If manager customized Playing XI order, honor it cleanly
  if (team.customXIIds && team.customXIIds.length === 11) {
    const squadMap = new Map(team.squad.map((s) => [s.player.id, s]));
    const customXI = team.customXIIds
      .map((id) => squadMap.get(id))
      .filter((s): s is AcquiredPlayer => Boolean(s));
    if (customXI.length === 11) {
      playingXI.splice(0, playingXI.length, ...customXI);
      overseasInXI = playingXI.filter((p) => p.player.isOverseas).length;
    }
  }

  // 7. Pick Impact Player wisely from remaining squad (respecting max 4 overseas rule,
  // excluding C/VC, and prioritizing pure specialists over AR/WK)
  const xiIds = new Set(playingXI.map((p) => p.player.id));
  const xiBowlingCount = playingXI.filter(
    (p) => p.player.role === 'BOWL' || p.player.role === 'AR'
  ).length;
  const eligibleImpactPool = sorted.filter(
    (item) =>
      !xiIds.has(item.player.id) &&
      item.player.id !== team.captainId &&
      item.player.id !== team.viceCaptainId &&
      (!item.player.isOverseas || overseasInXI < 4)
  );
  const customImpact =
    team.customImpactId !== undefined
      ? eligibleImpactPool.find((i) => i.player.id === team.customImpactId) ?? null
      : null;
  const needBowlImpact = xiBowlingCount < 6;
  const preferredImpact = needBowlImpact
    ? eligibleImpactPool.find((item) => item.player.role === 'BOWL') ??
      eligibleImpactPool.find((item) => item.player.role === 'AR')
    : eligibleImpactPool.find((item) => item.player.role === 'BAT') ??
      eligibleImpactPool.find(
        (item) =>
          item.player.role === 'WK' ||
          (item.player.role === 'AR' &&
            item.player.ratings.batting - item.player.ratings.bowling >= 20)
      ) ??
      eligibleImpactPool.find((item) => item.player.role === 'AR');
  const impactPlayer =
    team.customImpactId !== undefined
      ? customImpact
      : preferredImpact ?? eligibleImpactPool[0] ?? null;

  // Compute sub-scores from XI
  const batters = playingXI.filter((p) => ['BAT', 'WK', 'AR'].includes(p.player.role));
  const bowlers = playingXI.filter((p) => ['BOWL', 'AR'].includes(p.player.role));
  const reserves = team.squad.filter((p) => !xiIds.has(p.player.id));

  const topSixBat = [...batters]
    .sort((a, b) => b.player.ratings.batting - a.player.ratings.batting)
    .slice(0, 6);
  const avgTopBat =
    topSixBat.length > 0
      ? topSixBat.reduce((sum, p) => sum + p.player.ratings.batting, 0) / topSixBat.length
      : 40;
  const avgBatting =
    batters.length > 0
      ? batters.reduce((sum, p) => sum + p.player.ratings.batting, 0) / batters.length
      : 40;
  const reserveBatAvg =
    reserves.length > 0
      ? [...reserves]
          .sort((a, b) => b.player.ratings.batting - a.player.ratings.batting)
          .slice(0, 3)
          .reduce((sum, p) => sum + p.player.ratings.batting, 0) /
        Math.min(3, reserves.length)
      : avgBatting * 0.75;

  const topFiveBowl = [...bowlers]
    .sort((a, b) => b.player.ratings.bowling - a.player.ratings.bowling)
    .slice(0, 5);
  const avgTopBowl =
    topFiveBowl.length > 0
      ? topFiveBowl.reduce((sum, p) => sum + p.player.ratings.bowling, 0) / topFiveBowl.length
      : 40;
  const avgBowling =
    bowlers.length > 0
      ? bowlers.reduce((sum, p) => sum + p.player.ratings.bowling, 0) / bowlers.length
      : 40;
  const reserveBowlAvg =
    reserves.length > 0
      ? [...reserves]
          .sort((a, b) => b.player.ratings.bowling - a.player.ratings.bowling)
          .slice(0, 3)
          .reduce((sum, p) => sum + p.player.ratings.bowling, 0) /
        Math.min(3, reserves.length)
      : avgBowling * 0.75;

  const avgFielding =
    playingXI.length > 0
      ? playingXI.reduce((sum, p) => sum + p.player.ratings.fielding, 0) / playingXI.length
      : 70;

  const wkCount = playingXI.filter((p) => p.player.role === 'WK').length;
  const squadWkCount = team.squad.filter((p) => p.player.role === 'WK').length;
  const arCount = playingXI.filter((p) => p.player.role === 'AR').length;
  const bowlCount = bowlers.length;

  let balanceRaw = 26;
  if (wkCount >= 1) balanceRaw += 8;
  if (squadWkCount >= 2) balanceRaw += 3;
  balanceRaw += Math.min(18, bowlCount * 3);
  balanceRaw += Math.min(12, arCount * 4);
  balanceRaw += Math.min(8, Math.max(0, team.squad.length - 16));
  balanceRaw += (avgFielding / 100) * 10;
  if (playingXI.length === 11) balanceRaw += 4;
  const balanceScore = Math.round(Math.min(100, Math.max(40, balanceRaw)));

  const stretch = (raw: number, center = 85, factor = 2.2) =>
    Math.min(98, Math.max(45, center + (raw - center) * factor));

  const battingRaw = stretch(avgTopBat * 0.65 + avgBatting * 0.25 + reserveBatAvg * 0.1);
  const bowlingRaw = stretch(avgTopBowl * 0.7 + avgBowling * 0.2 + reserveBowlAvg * 0.1);
  const battingScore = Math.round(battingRaw);
  const bowlingScore = Math.round(bowlingRaw);

  // Home ground fit score based on pitchType (continuous so teams don't tie at 100)
  const pitch = team.franchise.homeGround.pitchType;
  const isSpinner = (b: string) => {
    const s = b.toLowerCase();
    return s.includes('break') || s.includes('orthodox') || s.includes('spin');
  };
  const isPacer = (b: string) => {
    const s = b.toLowerCase();
    return s.includes('fast') || s.includes('medium');
  };

  const xiSpinners = playingXI.filter(
    (p) => isSpinner(p.player.bowlingStyle) && p.player.ratings.bowling >= 65
  );
  const xiPacers = playingXI.filter(
    (p) => isPacer(p.player.bowlingStyle) && p.player.ratings.bowling >= 70
  );
  const avgSpinQuality =
    xiSpinners.length > 0
      ? xiSpinners.reduce((s, p) => s + p.player.ratings.bowling, 0) / xiSpinners.length
      : 60;
  const avgPaceQuality =
    xiPacers.length > 0
      ? xiPacers.reduce((s, p) => s + p.player.ratings.bowling, 0) / xiPacers.length
      : 60;

  let homeRaw = 52;
  if (pitch === 'SPIN_FRIENDLY') {
    homeRaw += Math.min(20, xiSpinners.length * 7.5);
    homeRaw += (avgSpinQuality / 100) * 14;
    homeRaw += (avgBatting / 100) * 12;
  } else if (pitch === 'PACE_BOUNCE') {
    homeRaw += Math.min(20, xiPacers.length * 6.8);
    homeRaw += (avgPaceQuality / 100) * 14;
    homeRaw += (avgBatting / 100) * 12;
  } else if (pitch === 'BATTING_PARADISE') {
    homeRaw += (battingRaw / 100) * 26;
    homeRaw += Math.min(12, xiPacers.length * 4);
    homeRaw += (avgFielding / 100) * 8;
  } else {
    // BALANCED
    homeRaw += Math.min(12, xiSpinners.length * 5) + Math.min(12, xiPacers.length * 4);
    homeRaw += Math.min(10, arCount * 3.5);
    homeRaw += ((avgBatting + avgBowling) / 200) * 12;
  }
  const homeAdvantageScore = Math.round(Math.min(100, homeRaw));

  const rawOverall =
    battingRaw * 0.30 +
    bowlingRaw * 0.30 +
    balanceRaw * 0.25 +
    homeRaw * 0.15;
  const overallScore = Math.round(
    Math.min(97, Math.max(58, 86 + (rawOverall - 86) * 2.2))
  );

  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (battingScore >= 85) strengths.push('Explosive top-to-middle batting firepower');
  else if (battingScore < 78) weaknesses.push('Batting unit lacks star firepower');

  if (bowlingScore >= 85) strengths.push('Potent wicket-taking bowling attack');
  else if (bowlingScore < 78) weaknesses.push('Bowling attack may leak runs at the death');

  if (homeAdvantageScore >= 85) {
    strengths.push(
      `Tailored for ${team.franchise.homeGround.city} (${team.franchise.homeGround.pitchLabel})`
    );
  } else if (homeAdvantageScore < 78) {
    weaknesses.push(
      `Suboptimal fit for ${team.franchise.homeGround.city} (${team.franchise.homeGround.pitchLabel})`
    );
  }

  if (arCount >= 3) strengths.push('Deep all-rounder versatility');
  if (wkCount === 0) weaknesses.push('No specialist wicketkeeper in XI');
  else if (squadWkCount < 2) weaknesses.push('No backup wicketkeeper on the bench');
  if (bowlCount < 5) weaknesses.push('Short on 5th/6th bowling options');
  if (xiSpinners.length < 2) weaknesses.push('Light on frontline spin options in XI');
  if (xiPacers.length < 2) weaknesses.push('Thin frontline pace attack in XI');
  if (arCount < 2) weaknesses.push('Limited all-rounder flexibility in XI');
  if (avgFielding < 78) weaknesses.push('Below-par fielding unit');
  if (team.squad.length < 18) weaknesses.push(`Undersized squad (${team.squad.length}/18)`);

  if (strengths.length === 0) strengths.push('Well-rounded squad depth');
  if (weaknesses.length === 0) {
    const minArea = [
      { label: 'batting firepower', val: battingScore },
      { label: 'bowling depth', val: bowlingScore },
      { label: `${team.franchise.homeGround.pitchLabel.toLowerCase()} pitch fit`, val: homeAdvantageScore },
    ].sort((a, b) => a.val - b.val)[0];
    if (minArea.val < 86) {
      weaknesses.push(`Relative soft spot in ${minArea.label} (${minArea.val}/100)`);
    } else {
      weaknesses.push('No glaring structural gaps');
    }
  }

  const auctionedPool = team.squad.filter((p) => p.acquiredVia !== 'RETENTION');
  const valuePool = auctionedPool.length > 0 ? auctionedPool : team.squad;
  const bestValueBuy =
    [...valuePool].sort((a, b) => {
      const valA = a.player.ratings.overall / Math.max(30, a.priceLakhs);
      const valB = b.player.ratings.overall / Math.max(30, b.priceLakhs);
      return valB - valA;
    })[0] ?? null;

  const mostExpensiveBuy =
    [...team.squad].sort((a, b) => b.priceLakhs - a.priceLakhs)[0] ?? null;

  const leadershipPool = playingXI.length >= 2 ? playingXI : team.squad;
  const rankedLeaders = [...leadershipPool].sort((a, b) => {
    const score = (p: AcquiredPlayer) => {
      const pedigree = CAPTAINCY_PEDIGREE[p.player.name.toLowerCase()] ?? 35;
      return (
        pedigree +
        (!p.player.isUncapped ? 6 : -12) +
        (!p.player.isOverseas ? 3 : 0) +
        (p.player.role === 'BOWL' ? -4 : 2) +
        p.player.ratings.overall * 0.1
      );
    };
    return score(b) - score(a);
  });
  const squadIdSet = new Set(team.squad.map((s) => s.player.id));
  const fixedCaptainName = IPL_2027_CAPTAINS[team.franchise.id]?.toLowerCase();
  const fixedCaptain = fixedCaptainName
    ? leadershipPool.find((p) => p.player.name.toLowerCase() === fixedCaptainName)
    : undefined;
  const captainId =
    team.captainId && squadIdSet.has(team.captainId)
      ? team.captainId
      : fixedCaptain?.player.id ?? rankedLeaders[0]?.player.id ?? null;

  const fixedVcName = IPL_2027_VICE_CAPTAINS[team.franchise.id]?.toLowerCase();
  const fixedVc = fixedVcName
    ? leadershipPool.find(
        (p) =>
          p.player.name.toLowerCase() === fixedVcName && p.player.id !== captainId
      )
    : undefined;
  const viceCaptainId =
    team.viceCaptainId &&
    squadIdSet.has(team.viceCaptainId) &&
    team.viceCaptainId !== captainId
      ? team.viceCaptainId
      : fixedVc?.player.id ??
        rankedLeaders.find((p) => p.player.id !== captainId)?.player.id ??
        null;

  const wkPool = playingXI.filter((p) => p.player.role === 'WK');
  const squadWkPool = team.squad.filter((p) => p.player.role === 'WK');
  const bestWk =
    [...(wkPool.length > 0 ? wkPool : squadWkPool)].sort(
      (a, b) => b.player.ratings.overall - a.player.ratings.overall
    )[0] ??
    [...playingXI].sort(
      (a, b) => b.player.ratings.fielding - a.player.ratings.fielding
    )[0];
  const wicketkeeperId =
    team.wicketkeeperId && squadIdSet.has(team.wicketkeeperId)
      ? team.wicketkeeperId
      : bestWk?.player.id ?? null;

  return {
    teamId: team.franchise.id,
    overallScore,
    grade: computeGradeLetter(overallScore),
    battingScore,
    bowlingScore,
    balanceScore,
    homeAdvantageScore,
    playingXI,
    impactPlayer,
    captainId,
    viceCaptainId,
    wicketkeeperId,
    strengths,
    weaknesses,
    bestValueBuy,
    mostExpensiveBuy,
  };
}
