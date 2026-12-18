import { levelForXp } from "@/lib/progression";
import { restoreCareer } from "@/lib/career";
import { perkById, DEFAULT_PERK_ID } from "@/lib/perks";
import { parseSavedLoadouts } from "@/lib/saved-loadouts";
import { cosmeticById, parseEquippedCharms } from "@/lib/cosmetics";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { WEAPONS } from "@/lib/game-data";
import { resolvePlayerKey, verifyProfileExport } from "@/lib/auth";
import { parseWeaponConditionStats } from "@/lib/armory-challenges";

export const dynamic = "force-dynamic";

interface ExportData {
  format?: string;
  signature?: string;
  playerKey: string;
  player: {
    name: string;
    level: number;
    careerRank?: number;
    careerXp?: number;
    careerTokensSpent?: number;
    wonderTokenLedgerReady?: boolean;
    wonderLegacyCredits?: number;
    selectedTitle?: string;
    selectedReticle?: string;
    selectedNameplate?: string;
    equippedCharms?: string;
    pvpBestKillstreak?: number;
    xp: number;
    credits: number;
    kills: number;
    deaths: number;
    matchesPlayed: number;
    matchesWon: number;
    survivalBestWave: number;
    selectedSkin: string;
    dailyChallengesCompleted: number;
    weeklyChallengesCompleted: number;
    eliteChallengesCompleted: number;
    totalChallengesCompleted: number;
    bestKillstreak?: number;
  };
  weaponUnlocks?: { weaponId: string }[];
  skinUnlocks?: { weaponId: string; skinId: string }[];
  attachmentUnlocks?: { weaponId: string; attachmentId: string }[];
  playerSkinUnlocks?: { skinId: string }[];
  loadout?: {
    perkId?: string;
    primaryReticle?: string;
    secondaryReticle?: string;
    primaryCharm?: string;
    secondaryCharm?: string;
    secondaryWeaponSkin?: string;
    meleeWeaponSkin?: string;
    weaponSetups?: string;
    savedLoadouts?: string;
    primaryWeapon: string;
    secondaryWeapon: string;
    meleeWeapon: string;
    weaponSkin: string;
    playerSkin: string;
    attachments: string;
    secondaryAttachments: string;
    meleeAttachments: string;
  } | null;
  achievements?: { achievementId: string; earnedAt: string }[];
  weaponProgress?: { weaponId: string; kills: number; headshots: number; conditionStats?: string }[];
  weaponPrestiges?: { weaponId: string; legacyReward?: boolean }[];
  wonderUnlocks?: { weaponId: string }[];
  wonderTokenAwards?: { weaponId: string; legacy?: boolean }[];
  careerContracts?: { cycle: number; contractId: string; goal: number; progress: number; completed: boolean }[];
  careerRewards?: { cycle: number }[];
  careerShopPurchases?: { itemKey: string; currency: string; cost: number }[];
  matchRecords?: {
    mode: string;
    online: boolean;
    kills: number;
    deaths: number;
    headshots: number;
    score: number;
    placement: number;
    won: boolean;
    durationSec: number;
    weaponId: string;
    waves: number;
    playedAt: string;
  }[];
}

const MAX_STAT_INT = 100_000_000;

function safeNonNegInt(value: unknown, max = MAX_STAT_INT): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.floor(value)));
}

function safeDate(value: unknown): Date {
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function safeString(value: unknown, fallback: string, maxLen = 128): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { data, playerKey: bodyKey } = body as { data?: ExportData; playerKey?: string };

  if (!data || typeof data !== "object" || typeof data.playerKey !== "string" || !data.player || typeof data.player !== "object") {
    return NextResponse.json({ error: "Invalid export data: missing playerKey or player fields" }, { status: 400 });
  }

  // Require server-signed backups by default to prevent arbitrary XP/credit/unlock injection.
  // Self-hosted LAN admins recovering pre-signature files can opt in via VANGUARD_ALLOW_UNSIGNED_IMPORT=true.
  const allowUnsigned = process.env.VANGUARD_ALLOW_UNSIGNED_IMPORT === "true";
  const hasValidSignature = verifyProfileExport(data as unknown as Record<string, unknown>, data.signature);
  if (!hasValidSignature && !allowUnsigned) {
    return NextResponse.json(
      { error: "Invalid or missing backup signature. Only unmodified exports created by this server can be imported." },
      { status: 403 },
    );
  }

  // Resolve the current session/guest key. Account-owned playerKeys always require
  // a valid session cookie (enforced by resolvePlayerKey).
  const { playerKey: resolvedKey, session, authRequired } = await resolvePlayerKey(req, bodyKey);
  if (authRequired) {
    return NextResponse.json({ error: "Sign in to import a profile for this account" }, { status: 401 });
  }
  if (!resolvedKey) {
    return NextResponse.json({ error: "playerKey required" }, { status: 400 });
  }
  const targetKey = data.playerKey;
  if (resolvedKey !== targetKey) {
    return NextResponse.json(
      { error: session ? "Cannot import a profile that doesn't belong to your account" : "playerKey must match the export's playerKey" },
      { status: 403 },
    );
  }

  const rawP = data.player;
  const p = {
    name: safeString(rawP.name, "Recruit", 20),
    xp: safeNonNegInt(rawP.xp),
    credits: safeNonNegInt(rawP.credits),
    kills: safeNonNegInt(rawP.kills),
    deaths: safeNonNegInt(rawP.deaths),
    matchesPlayed: safeNonNegInt(rawP.matchesPlayed),
    matchesWon: safeNonNegInt(rawP.matchesWon),
    survivalBestWave: safeNonNegInt(rawP.survivalBestWave, 10_000),
    selectedSkin: safeString(rawP.selectedSkin, "default", 64),
    selectedTitle: typeof rawP.selectedTitle === "string" ? rawP.selectedTitle.slice(0, 64) : undefined,
    selectedReticle: typeof rawP.selectedReticle === "string" ? rawP.selectedReticle : undefined,
    selectedNameplate: typeof rawP.selectedNameplate === "string" ? rawP.selectedNameplate : undefined,
    equippedCharms: typeof rawP.equippedCharms === "string" ? rawP.equippedCharms : undefined,
    pvpBestKillstreak: safeNonNegInt(rawP.pvpBestKillstreak, 1000),
    dailyChallengesCompleted: safeNonNegInt(rawP.dailyChallengesCompleted),
    weeklyChallengesCompleted: safeNonNegInt(rawP.weeklyChallengesCompleted),
    eliteChallengesCompleted: safeNonNegInt(rawP.eliteChallengesCompleted),
    totalChallengesCompleted: safeNonNegInt(rawP.totalChallengesCompleted),
    bestKillstreak: safeNonNegInt(rawP.bestKillstreak, 1000),
    careerRank: rawP.careerRank !== undefined ? safeNonNegInt(rawP.careerRank, 10_000) : undefined,
    careerXp: rawP.careerXp !== undefined ? safeNonNegInt(rawP.careerXp) : undefined,
    careerTokensSpent: rawP.careerTokensSpent !== undefined ? safeNonNegInt(rawP.careerTokensSpent, 100_000) : undefined,
    wonderTokenLedgerReady: rawP.wonderTokenLedgerReady === true,
    wonderLegacyCredits: rawP.wonderLegacyCredits !== undefined ? safeNonNegInt(rawP.wonderLegacyCredits, 100) : 0,
  };

  await db.$transaction(async (tx) => {
    const existing = await tx.player.findUnique({
      where: { playerKey: targetKey },
      include: { loadout: true },
    });

    const career = restoreCareer(existing, p);
    const existingShopPurchases = existing ? await tx.careerShopPurchase.count({ where: { playerId: existing.id } }) : 0;
    const restoredTokensSpent = Math.max(existing?.careerTokensSpent ?? 0, p.careerTokensSpent ?? 0);
    const restoredXp = Math.max(existing?.xp ?? 0, p.xp);
    const restoredWonderCredits = Math.max(existing?.wonderLegacyCredits ?? 0, p.wonderLegacyCredits);
    const restoredWonderReady = (existing?.wonderTokenLedgerReady ?? false) || p.wonderTokenLedgerReady;
    const restoredPerk = perkById(data.loadout?.perkId);
    const legacyCharms = parseEquippedCharms(p.equippedCharms);
    const cosmeticChoice = (id: string | undefined, kind: "reticle" | "charm", fallback: string) =>
      typeof id === "string" && cosmeticById(id, kind) ? id : fallback;
    const restoredLoadout = {
      primaryReticle: cosmeticChoice(data.loadout?.primaryReticle ?? p.selectedReticle, "reticle", "classic"),
      secondaryReticle: cosmeticChoice(data.loadout?.secondaryReticle ?? p.selectedReticle, "reticle", "classic"),
      primaryCharm: cosmeticChoice(data.loadout?.primaryCharm ?? legacyCharms[data.loadout?.primaryWeapon ?? ""], "charm", "none"),
      secondaryCharm: cosmeticChoice(data.loadout?.secondaryCharm ?? legacyCharms[data.loadout?.secondaryWeapon ?? ""], "charm", "none"),
      cosmeticsMigrated: true,
      perkId: restoredPerk.unlockLevel <= levelForXp(restoredXp) ? restoredPerk.id : DEFAULT_PERK_ID,
      ...(typeof data.loadout?.secondaryWeaponSkin === "string" ? { secondaryWeaponSkin: data.loadout.secondaryWeaponSkin } : {}),
      ...(typeof data.loadout?.meleeWeaponSkin === "string" ? { meleeWeaponSkin: data.loadout.meleeWeaponSkin } : {}),
      ...(typeof data.loadout?.weaponSetups === "string" ? { weaponSetups: data.loadout.weaponSetups } : {}),
      ...(typeof data.loadout?.savedLoadouts === "string" ? { savedLoadouts: JSON.stringify(parseSavedLoadouts(data.loadout.savedLoadouts)) } : {}),
    };

    if (existing) {
      await tx.player.update({
        where: { id: existing.id },
        data: {
          name: p.name,
          level: levelForXp(restoredXp),
          ...career,
          careerTokensSpent: restoredTokensSpent,
          wonderTokenLedgerReady: restoredWonderReady,
          wonderLegacyCredits: restoredWonderCredits,
          ...(p.selectedTitle !== undefined ? { selectedTitle: p.selectedTitle } : {}),
          ...(p.selectedReticle && cosmeticById(p.selectedReticle, "reticle") ? { selectedReticle: p.selectedReticle } : {}),
          ...(p.selectedNameplate && cosmeticById(p.selectedNameplate, "nameplate") ? { selectedNameplate: p.selectedNameplate } : {}),
          ...(p.equippedCharms ? { equippedCharms: JSON.stringify({ ...parseEquippedCharms(existing.equippedCharms), ...parseEquippedCharms(p.equippedCharms) }) } : {}),
          pvpBestKillstreak: Math.max(existing.pvpBestKillstreak, p.pvpBestKillstreak),
          xp: restoredXp,
          credits: existing.careerRank > 0 || existingShopPurchases > 0 ? existing.credits : Math.max(existing.credits, p.credits),
          kills: Math.max(existing.kills, p.kills),
          deaths: Math.max(existing.deaths, p.deaths),
          matchesPlayed: Math.max(existing.matchesPlayed, p.matchesPlayed),
          matchesWon: Math.max(existing.matchesWon, p.matchesWon),
          survivalBestWave: Math.max(existing.survivalBestWave, p.survivalBestWave),
          selectedSkin: p.selectedSkin,
          dailyChallengesCompleted: Math.max(existing.dailyChallengesCompleted, p.dailyChallengesCompleted),
          weeklyChallengesCompleted: Math.max(existing.weeklyChallengesCompleted, p.weeklyChallengesCompleted),
          eliteChallengesCompleted: Math.max(existing.eliteChallengesCompleted, p.eliteChallengesCompleted),
          totalChallengesCompleted: Math.max(existing.totalChallengesCompleted, p.totalChallengesCompleted),
          bestKillstreak: Math.max(existing.bestKillstreak, p.bestKillstreak),
        },
      });
    } else {
      await tx.player.create({
        data: {
          playerKey: targetKey,
          name: p.name,
          level: levelForXp(p.xp),
          ...career,
          careerTokensSpent: restoredTokensSpent,
          wonderTokenLedgerReady: restoredWonderReady,
          wonderLegacyCredits: restoredWonderCredits,
          selectedTitle: p.selectedTitle ?? "",
          selectedReticle: p.selectedReticle && cosmeticById(p.selectedReticle, "reticle") ? p.selectedReticle : "classic",
          selectedNameplate: p.selectedNameplate && cosmeticById(p.selectedNameplate, "nameplate") ? p.selectedNameplate : "standard",
          equippedCharms: JSON.stringify(parseEquippedCharms(p.equippedCharms)),
          pvpBestKillstreak: p.pvpBestKillstreak,
          xp: p.xp,
          credits: p.credits,
          kills: p.kills,
          deaths: p.deaths,
          matchesPlayed: p.matchesPlayed,
          matchesWon: p.matchesWon,
          survivalBestWave: p.survivalBestWave,
          selectedSkin: p.selectedSkin,
          dailyChallengesCompleted: p.dailyChallengesCompleted,
          weeklyChallengesCompleted: p.weeklyChallengesCompleted,
          eliteChallengesCompleted: p.eliteChallengesCompleted,
          totalChallengesCompleted: p.totalChallengesCompleted,
          bestKillstreak: p.bestKillstreak,
        },
      });
    }

    const player = await tx.player.findUniqueOrThrow({ where: { playerKey: targetKey }, include: { loadout: true } });

    if (Array.isArray(data.weaponUnlocks) && data.weaponUnlocks.length) {
      const existingW = new Set((await tx.weaponUnlock.findMany({ where: { playerId: player.id } })).map((u) => u.weaponId));
      const seen = new Set<string>();
      const toCreate = data.weaponUnlocks.filter((u) => {
        if (!u || typeof u.weaponId !== "string" || existingW.has(u.weaponId) || seen.has(u.weaponId)) return false;
        seen.add(u.weaponId);
        return true;
      });
      if (toCreate.length) await tx.weaponUnlock.createMany({ data: toCreate.map((u) => ({ playerId: player.id, weaponId: u.weaponId })) });
    }
    if (Array.isArray(data.skinUnlocks) && data.skinUnlocks.length) {
      const existingS = new Set((await tx.skinUnlock.findMany({ where: { playerId: player.id } })).map((u) => `${u.weaponId}:${u.skinId}`));
      const seen = new Set<string>();
      const toCreate = data.skinUnlocks.filter((u) => {
        if (!u || typeof u.weaponId !== "string" || typeof u.skinId !== "string") return false;
        const k = `${u.weaponId}:${u.skinId}`;
        if (existingS.has(k) || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (toCreate.length) await tx.skinUnlock.createMany({ data: toCreate.map((u) => ({ playerId: player.id, weaponId: u.weaponId, skinId: u.skinId })) });
    }
    if (Array.isArray(data.attachmentUnlocks) && data.attachmentUnlocks.length) {
      const existingA = new Set((await tx.attachmentUnlock.findMany({ where: { playerId: player.id } })).map((u) => `${u.weaponId}:${u.attachmentId}`));
      const seen = new Set<string>();
      const toCreate = data.attachmentUnlocks.filter((u) => {
        if (!u || typeof u.weaponId !== "string" || typeof u.attachmentId !== "string") return false;
        const k = `${u.weaponId}:${u.attachmentId}`;
        if (existingA.has(k) || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (toCreate.length) await tx.attachmentUnlock.createMany({ data: toCreate.map((u) => ({ playerId: player.id, weaponId: u.weaponId, attachmentId: u.attachmentId })) });
    }

    const candidateOperatorSkins = [
      ...(Array.isArray(data.playerSkinUnlocks) ? data.playerSkinUnlocks.map((u) => u?.skinId) : []),
      p.selectedSkin,
    ].filter((id): id is string => typeof id === "string" && id !== "default");
    if (candidateOperatorSkins.length) {
      const existingOps = new Set((await tx.playerSkinUnlock.findMany({ where: { playerId: player.id } })).map((u) => u.skinId));
      const toCreate = [...new Set(candidateOperatorSkins)].filter((id) => !existingOps.has(id));
      if (toCreate.length) {
        await tx.playerSkinUnlock.createMany({ data: toCreate.map((skinId) => ({ playerId: player.id, skinId })) });
      }
    }

    if (data.loadout && typeof data.loadout === "object") {
      const loadoutData = {
        ...restoredLoadout,
        primaryWeapon: safeString(data.loadout.primaryWeapon, "rifle_ar", 64),
        secondaryWeapon: safeString(data.loadout.secondaryWeapon, "pistol_side", 64),
        meleeWeapon: safeString(data.loadout.meleeWeapon, "knife_tactical", 64),
        weaponSkin: safeString(data.loadout.weaponSkin, "default", 64),
        playerSkin: safeString(data.loadout.playerSkin, "default", 64),
        attachments: typeof data.loadout.attachments === "string" ? data.loadout.attachments : "{}",
        secondaryAttachments: typeof data.loadout.secondaryAttachments === "string" ? data.loadout.secondaryAttachments : "{}",
        meleeAttachments: typeof data.loadout.meleeAttachments === "string" ? data.loadout.meleeAttachments : "{}",
      };
      if (player.loadout) {
        await tx.loadout.update({ where: { playerId: player.id }, data: loadoutData });
      } else {
        await tx.loadout.create({ data: { playerId: player.id, ...loadoutData } });
      }
    }

    if (Array.isArray(data.achievements) && data.achievements.length) {
      const existingAch = new Set((await tx.playerAchievement.findMany({ where: { playerId: player.id } })).map((a) => a.achievementId));
      const seen = new Set<string>();
      const toCreate = data.achievements.filter((a) => {
        if (!a || typeof a.achievementId !== "string" || existingAch.has(a.achievementId) || seen.has(a.achievementId)) return false;
        seen.add(a.achievementId);
        return true;
      });
      if (toCreate.length) {
        await tx.playerAchievement.createMany({
          data: toCreate.map((a) => ({ playerId: player.id, achievementId: a.achievementId, earnedAt: safeDate(a.earnedAt) })),
        });
      }
    }

    if (Array.isArray(data.weaponProgress) && data.weaponProgress.length) {
      for (const wp of data.weaponProgress) {
        if (!wp || typeof wp.weaponId !== "string") continue;
        const wpKills = safeNonNegInt(wp.kills);
        const wpHeadshots = Math.min(wpKills, safeNonNegInt(wp.headshots));
        const existingWp = await tx.weaponProgress.findUnique({ where: { playerId_weaponId: { playerId: player.id, weaponId: wp.weaponId } } });
        const imported = parseWeaponConditionStats(wp.conditionStats);
        if (existingWp) {
          const retained = parseWeaponConditionStats(existingWp.conditionStats);
          for (const key of Object.keys(retained) as Array<keyof typeof retained>) {
            retained[key] = Math.max(retained[key], imported[key]);
          }
          await tx.weaponProgress.update({
            where: { id: existingWp.id },
            data: {
              kills: Math.max(existingWp.kills, wpKills),
              headshots: Math.max(existingWp.headshots, wpHeadshots),
              conditionStats: JSON.stringify(retained),
            },
          });
        } else {
          await tx.weaponProgress.create({
            data: {
              playerId: player.id,
              weaponId: wp.weaponId,
              kills: wpKills,
              headshots: wpHeadshots,
              conditionStats: JSON.stringify(imported),
            },
          });
        }
      }
    }

    if (Array.isArray(data.weaponPrestiges) && data.weaponPrestiges.length) {
      for (const entry of data.weaponPrestiges) {
        if (!entry || typeof entry.weaponId !== "string") continue;
        if (!WEAPONS.some((w) => w.id === entry.weaponId && !w.wonder)) continue;
        await tx.weaponPrestige.upsert({
          where: { playerId_weaponId: { playerId: player.id, weaponId: entry.weaponId } },
          create: { playerId: player.id, weaponId: entry.weaponId, legacyReward: entry.legacyReward !== false },
          update: {},
        });
      }
    }
    if (Array.isArray(data.wonderTokenAwards) && data.wonderTokenAwards.length) {
      for (const entry of data.wonderTokenAwards) {
        if (!entry || typeof entry.weaponId !== "string") continue;
        if (!WEAPONS.some((w) => w.id === entry.weaponId && !w.wonder)) continue;
        const prestige = await tx.weaponPrestige.findUnique({
          where: { playerId_weaponId: { playerId: player.id, weaponId: entry.weaponId } },
        });
        if (!prestige) continue;
        await tx.wonderTokenAward.upsert({
          where: { playerId_weaponId: { playerId: player.id, weaponId: entry.weaponId } },
          create: { playerId: player.id, weaponId: entry.weaponId, legacy: entry.legacy === true },
          update: {},
        });
      }
    }
    if (Array.isArray(data.wonderUnlocks) && data.wonderUnlocks.length) {
      for (const entry of data.wonderUnlocks) {
        if (!entry || typeof entry.weaponId !== "string") continue;
        if (!WEAPONS.some((w) => w.id === entry.weaponId && w.wonder)) continue;
        const owned = await tx.wonderUnlock.findUnique({
          where: { playerId_weaponId: { playerId: player.id, weaponId: entry.weaponId } },
        });
        if (owned) continue;
        const [earned, spent, account, legacyPrestiges] = await Promise.all([
          tx.wonderTokenAward.count({ where: { playerId: player.id } }),
          tx.wonderUnlock.count({ where: { playerId: player.id } }),
          tx.player.findUniqueOrThrow({
            where: { id: player.id },
            select: { wonderTokenLedgerReady: true, wonderLegacyCredits: true },
          }),
          tx.weaponPrestige.count({ where: { playerId: player.id } }),
        ]);
        const allowed = account.wonderTokenLedgerReady
          ? earned + account.wonderLegacyCredits
          : Math.max(earned, legacyPrestiges);
        if (spent < allowed) {
          await tx.wonderUnlock.create({ data: { playerId: player.id, weaponId: entry.weaponId } });
        }
      }
    }

    for (const record of Array.isArray(data.careerRewards) ? data.careerRewards : []) {
      if (!record || !Number.isSafeInteger(record.cycle) || record.cycle < 0) continue;
      await tx.careerReward.upsert({
        where: { playerId_cycle: { playerId: player.id, cycle: record.cycle } },
        create: { playerId: player.id, cycle: record.cycle },
        update: {},
      });
    }
    for (const record of Array.isArray(data.careerContracts) ? data.careerContracts : []) {
      if (!record || !Number.isSafeInteger(record.cycle) || record.cycle < 0 || typeof record.contractId !== "string" || record.contractId.length > 80) continue;
      if (!Number.isSafeInteger(record.goal) || record.goal < 1 || !Number.isSafeInteger(record.progress) || record.progress < 0) continue;
      const key = { playerId: player.id, cycle: record.cycle, contractId: record.contractId };
      const existingContract = await tx.careerContract.findUnique({ where: { playerId_cycle_contractId: key } });
      await tx.careerContract.upsert({
        where: { playerId_cycle_contractId: key },
        create: { ...key, goal: record.goal, progress: Math.min(record.goal, record.progress), completed: !!record.completed },
        update: existingContract
          ? {
              progress: Math.max(existingContract.progress, Math.min(existingContract.goal, record.progress)),
              completed: existingContract.completed || !!record.completed,
            }
          : {},
      });
    }
    for (const record of Array.isArray(data.careerShopPurchases) ? data.careerShopPurchases : []) {
      if (
        !record ||
        typeof record.itemKey !== "string" ||
        record.itemKey.length > 128 ||
        !["career", "credits", "wonder"].includes(record.currency) ||
        !Number.isSafeInteger(record.cost) ||
        record.cost < 0
      ) continue;
      await tx.careerShopPurchase.upsert({
        where: { playerId_itemKey: { playerId: player.id, itemKey: record.itemKey } },
        create: { playerId: player.id, itemKey: record.itemKey, currency: record.currency, cost: record.cost },
        update: {},
      });
    }

    if (Array.isArray(data.matchRecords) && data.matchRecords.length) {
      const existingMR = await tx.matchRecord.findMany({ where: { playerId: player.id }, select: { playedAt: true, score: true, kills: true } });
      const seen = new Set(existingMR.map((m) => `${m.playedAt.toISOString()}:${m.score}:${m.kills}`));
      const toCreate: Array<{
        playerId: string;
        mode: string;
        online: boolean;
        kills: number;
        deaths: number;
        headshots: number;
        score: number;
        placement: number;
        won: boolean;
        durationSec: number;
        weaponId: string;
        waves: number;
        playedAt: Date;
      }> = [];
      for (const m of data.matchRecords) {
        if (!m || typeof m !== "object") continue;
        const playedAt = safeDate(m.playedAt);
        const kills = safeNonNegInt(m.kills, 500);
        const score = safeNonNegInt(m.score, 1_000_000);
        const sig = `${playedAt.toISOString()}:${score}:${kills}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        toCreate.push({
          playerId: player.id,
          mode: safeString(m.mode, "ffa", 32),
          online: !!m.online,
          kills,
          deaths: safeNonNegInt(m.deaths, 500),
          headshots: Math.min(kills, safeNonNegInt(m.headshots, 500)),
          score,
          placement: Math.max(1, safeNonNegInt(m.placement, 64)),
          won: !!m.won,
          durationSec: safeNonNegInt(m.durationSec, 7200),
          weaponId: safeString(m.weaponId, "rifle_ar", 64),
          waves: safeNonNegInt(m.waves, 10_000),
          playedAt,
        });
      }
      if (toCreate.length) {
        await tx.matchRecord.createMany({ data: toCreate });
      }
    }
  });

  return NextResponse.json({
    success: true,
    playerKey: targetKey,
    restored: {
      weaponUnlocks: data.weaponUnlocks?.length ?? 0,
      skinUnlocks: data.skinUnlocks?.length ?? 0,
      attachmentUnlocks: data.attachmentUnlocks?.length ?? 0,
      playerSkinUnlocks: data.playerSkinUnlocks?.length ?? 0,
      achievements: data.achievements?.length ?? 0,
      weaponProgress: data.weaponProgress?.length ?? 0,
      matchRecords: data.matchRecords?.length ?? 0,
    },
  });
}
