import { NextRequest, NextResponse } from "next/server";
import { applyMatchResult, type MatchResultInput } from "@/lib/player-service";
import { resolvePlayerKey, verifyOnlineMatchToken } from "@/lib/auth";
import { ExpiringNonceStore, SlidingWindowLimiter } from "@/lib/rate-limit";
import { normalizeSurvivalTier } from "@/lib/survival";
import { WEAPONS, ATTACHMENTS } from "@/lib/game-data";
import { canonicalMatchMapId } from "@/lib/game-protocol";
import { isTimeOfDay } from "@/lib/time-of-day";
import { WEAPON_CONDITION_METRICS, type WeaponConditionStats } from "@/lib/armory-challenges";

export const dynamic = "force-dynamic";

const matchCompleteLimiter = new SlidingWindowLimiter(12, 5 * 60 * 1000);
const completedMatchNonces = new ExpiringNonceStore(30 * 60 * 1000);

// POST /api/match/complete { playerKey, matchRunId?, onlineMatchToken?, kills, deaths, headshots, won, mode, score, online, durationSec, placement, weaponId, multikills, survivalWaves, killDifficulties, perWeaponKills }
// Awards XP & credits for a completed match. Online matches may include a
// server-signed onlineMatchToken; matchRunId / token nonce prevents replay.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = body as MatchResultInput & { matchRunId?: string; onlineMatchToken?: string };
  const { playerKey, authRequired } = await resolvePlayerKey(req, input?.playerKey);
  if (authRequired) return NextResponse.json({ error: "Player session required" }, { status: 401 });
  if (!playerKey) return NextResponse.json({ error: "playerKey required" }, { status: 400 });

  const limit = matchCompleteLimiter.consume(playerKey);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Match completions submitted too frequently. Please wait." }, { status: 429 });
  }

  const verifiedOnline = input.onlineMatchToken
    ? verifyOnlineMatchToken(input.onlineMatchToken, playerKey)
    : null;
  if (input.onlineMatchToken && !verifiedOnline) {
    return NextResponse.json({ error: "Invalid or expired match verification token" }, { status: 403 });
  }

  const dedupKey = verifiedOnline
    ? `tok:${verifiedOnline.nonce}`
    : typeof input.matchRunId === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(input.matchRunId)
      ? `run:${playerKey}:${input.matchRunId}`
      : null;
  if (dedupKey && !completedMatchNonces.claim(dedupKey)) {
    return NextResponse.json({ error: "Match result already recorded", duplicate: true }, { status: 409 });
  }

  // When a server-signed online token is present, use its authoritative core stats.
  const rawKills = verifiedOnline ? verifiedOnline.kills : input.kills;
  const rawDeaths = verifiedOnline ? verifiedOnline.deaths : input.deaths;
  const rawAssists = verifiedOnline ? verifiedOnline.assists : input.assists;
  const rawScore = verifiedOnline ? verifiedOnline.score : input.score;
  const rawWon = verifiedOnline ? verifiedOnline.won : !!input.won;
  const rawPlacement = verifiedOnline ? verifiedOnline.placement : input.placement;
  const rawMode = verifiedOnline ? verifiedOnline.mode : input.mode;
  const rawSurvivalWaves = verifiedOnline ? verifiedOnline.survivalWaves : (input as any).survivalWaves;
  const rawParticipants = verifiedOnline ? verifiedOnline.participants : input.participants;
  // A verified online result carries its own map and atmosphere identity.
  // Older tokens do not, so never fall back to unsigned request telemetry for
  // quest credit; filtered quests will receive zero until the token is renewed.
  const rawMapId = verifiedOnline ? verifiedOnline.mapId : input.mapId;
  const rawTimeOfDay = verifiedOnline ? verifiedOnline.timeOfDay : input.timeOfDay;

  // sanity caps to avoid absurd values
  const kills = Math.max(0, Math.min(200, Math.floor(rawKills ?? 0)));
  const deaths = Math.max(0, Math.min(200, Math.floor(rawDeaths ?? 0)));
  const headshots = Math.max(0, Math.min(kills, Math.floor(input.headshots ?? 0)));
  const mode: MatchResultInput["mode"] =
    rawMode === "searchdestroy" || rawMode === "hardpoint" || rawMode === "frontier" || rawMode === "ctf" || rawMode === "tdm" || rawMode === "killconfirmed" || rawMode === "survival" || rawMode === "gungame" || rawMode === "bounty" ? rawMode : "ffa";
  const rawModeStats=input.modeStats??{};
  const modeStats:MatchResultInput["modeStats"]={
    ...(mode==="searchdestroy"&&rawModeStats.searchDestroy?{searchDestroy:{
      redRounds:Math.max(0,Math.min(6,Math.floor(rawModeStats.searchDestroy.redRounds||0))),
      blueRounds:Math.max(0,Math.min(6,Math.floor(rawModeStats.searchDestroy.blueRounds||0))),
      roundsPlayed:Math.max(1,Math.min(11,Math.floor(rawModeStats.searchDestroy.roundsPlayed||1))),
      playerRoundsWon:Math.max(0,Math.min(6,Math.floor(rawModeStats.searchDestroy.playerRoundsWon||0))),
    }}:{}),
    ...(mode==="hardpoint"&&rawModeStats.hardpoint?{hardpoint:{
      redObjectiveSeconds:Math.max(0,Math.min(600,Math.floor(rawModeStats.hardpoint.redObjectiveSeconds||0))),
      blueObjectiveSeconds:Math.max(0,Math.min(600,Math.floor(rawModeStats.hardpoint.blueObjectiveSeconds||0))),
      contestedSeconds:Math.max(0,Math.min(600,Math.floor(rawModeStats.hardpoint.contestedSeconds||0))),
      redScore:Math.max(0,Math.min(200,Math.floor(rawModeStats.hardpoint.redScore||0))),
      blueScore:Math.max(0,Math.min(200,Math.floor(rawModeStats.hardpoint.blueScore||0))),
      playerObjectiveSeconds:Math.max(0,Math.min(600,Math.floor(rawModeStats.hardpoint.playerObjectiveSeconds||0))),
    }}:{}),
    ...(mode==="frontier"&&rawModeStats.frontier?{frontier:{ammoRemaining:Math.max(0,Math.min(2000,Math.floor(rawModeStats.frontier.ammoRemaining||0)))}}:{}),
  };
  // Per-weapon kill/headshot tallies (gungame). Sanitize: keep only entries with
  // numeric kills/headshots, cap each at the sanity-capped total kill count, and
  // verify the summed per-weapon kills don't exceed the reported total (defensive
  // — the engine should always produce a self-consistent map).
  const rawPerWeapon = input.perWeaponKills ?? {};
  const perWeaponKills: Record<string, { kills: number; headshots: number }> = {};
  let perWeaponKillsSum = 0;
  for (const [wid, entry] of Object.entries(rawPerWeapon)) {
    if (!entry || typeof entry !== "object") continue;
    const k = Math.max(0, Math.min(kills, Math.floor(Number(entry.kills) || 0)));
    const h = Math.max(0, Math.min(k, Math.floor(Number(entry.headshots) || 0)));
    if (k <= 0 && h <= 0) continue;
    perWeaponKillsSum += k;
    // Drop the map if it's inconsistent (sum exceeds total kills — would
    // double-count toward challenges). We keep the per-weapon entries only if
    // the sum is within tolerance (+5 for rounding/headshot edge cases).
    if (perWeaponKillsSum > kills + 5) {
      perWeaponKillsSum = -1;
      break;
    }
    perWeaponKills[wid] = { kills: k, headshots: h };
  }
  // Contextual metrics are per-kill subsets, never independently trusted totals.
  // Unknown weapons/conditions and inconsistent match counts are discarded.
  const validWeapons = new Set(WEAPONS.map(w => w.id));
  const perWeaponActions: Record<string, Partial<WeaponConditionStats>> = {};
  const rawActions = input.perWeaponActions;
  if (rawActions && typeof rawActions === "object" && !Array.isArray(rawActions)) {
    for (const [wid, raw] of Object.entries(rawActions)) {
      if (!validWeapons.has(wid) || !raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      // Context can't progress a different weapon than the one credited for kills.
      const weaponKillCap = perWeaponKillsSum >= 0 && Object.keys(perWeaponKills).length > 0
        ? (perWeaponKills[wid]?.kills ?? 0)
        : (wid === input.weaponId ? kills : 0);
      if (weaponKillCap <= 0) continue;
      const sanitized: Partial<WeaponConditionStats> = {};
      for (const metric of WEAPON_CONDITION_METRICS) {
        const value = (raw as Record<string, unknown>)[metric];
        if (typeof value === "number" && Number.isFinite(value) && value > 0) {
          sanitized[metric] = Math.min(weaponKillCap, Math.floor(value));
        }
      }
      if (Object.keys(sanitized).length) perWeaponActions[wid] = sanitized;
    }
  }
  // Per-attachment tallies are subsets of total kills; one kill may legitimately
  // count for multiple equipped attachments. Unknown IDs and invalid counts are discarded.
  const perAttachmentKills: Record<string, number> = {};
  const validAttachments = new Set(ATTACHMENTS.map(a => a.id));
  const rawAttachmentKills = input.perAttachmentKills;
  if (rawAttachmentKills && typeof rawAttachmentKills === "object" && !Array.isArray(rawAttachmentKills)) {
    for (const [attachmentId, count] of Object.entries(rawAttachmentKills)) {
      if (!validAttachments.has(attachmentId) || typeof count !== "number" || !Number.isFinite(count)) continue;
      const value = Math.max(0, Math.min(kills, Math.floor(count)));
      if (value) perAttachmentKills[attachmentId] = value;
    }
  }
  const mapId = canonicalMatchMapId(rawMapId);
  // Do not infer Day/Night from the map: Afterlight supports both room settings.
  // Invalid or absent telemetry stays absent and cannot satisfy a filtered quest.
  const timeOfDay = isTimeOfDay(rawTimeOfDay) ? rawTimeOfDay : undefined;
  const result = await applyMatchResult({
    playerKey,
    kills,
    deaths,
    headshots,
    assists: Math.max(0, Math.min(200, Math.floor(Number(rawAssists) || 0))),
    won: !!rawWon,
    mode,
    score: Math.max(0, Math.floor(rawScore ?? 0)),
    confirmations: mode === "killconfirmed" ? Math.max(0, Math.min(200, Math.floor(input.confirmations ?? 0))) : 0,
    denials: mode === "killconfirmed" ? Math.max(0, Math.min(200, Math.floor(input.denials ?? 0))) : 0,
    online: verifiedOnline ? true : !!input.online,
    durationSec: Math.max(0, Math.min(7200, Math.floor(input.durationSec ?? 0))),
    completed: input.completed === true,
    placement: Math.max(1, Math.min(16, Math.floor(rawPlacement ?? 1))),
    weaponId: typeof input.weaponId === "string" ? input.weaponId : "rifle_ar",
    multikills: Math.max(0, Math.min(30, Math.floor(input.multikills ?? 0))),
    bestStreak: Math.max(0, Math.min(30, Math.floor((input as any).bestStreak ?? 0))),
    maxNoDeathStreak: Math.max(0, Math.min(kills, Math.floor(Number(input.maxNoDeathStreak) || 0))),
    defenseKills: mode === "ctf" ? Math.max(0, Math.min(10, Math.floor(Number(input.defenseKills) || 0))) : 0,
    flagReturns: mode === "ctf" ? Math.max(0, Math.min(10, Math.floor(Number(input.flagReturns) || 0))) : 0,
    maxScoreDeficit: Math.max(0, Math.min(100, Math.floor(Number(input.maxScoreDeficit) || 0))),
    participants: Math.max(0, Math.min(32, Math.floor(Number(rawParticipants) || 0))),
    survivalWaves: Math.max(0, Math.min(999, Math.floor(rawSurvivalWaves ?? 0))),
    survivalTier: normalizeSurvivalTier(input.survivalTier),
    // Per-kill difficulty breakdown for difficulty-scaled XP. Cap the array
    // length at the (sanity-capped) kill count to avoid abuse.
    killDifficulties: Array.isArray(input.killDifficulties)
      ? (input.killDifficulties as string[]).slice(0, kills)
      : [],
    // Per-weapon kill attribution (gungame). Pass through only if the sanitized
    // map is consistent (perWeaponKillsSum === -1 signals inconsistency → drop)
    // AND non-empty (an empty {} would cause metricDelta to skip the weaponId
    // fallback path for per-weapon metrics like kills_with_shotgun, breaking
    // FFA/TDM challenge progression where perWeaponKills isn't sent).
    perWeaponKills: perWeaponKillsSum >= 0 && Object.keys(perWeaponKills).length > 0 ? perWeaponKills : undefined,
    perWeaponActions,
    perAttachmentKills,
    modeStats,
    mapId,
    timeOfDay,
  });
  return NextResponse.json(result);
}
