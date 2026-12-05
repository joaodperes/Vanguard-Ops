import { levelForXp } from "@/lib/progression";
import { ownsOperativeSkin, ownsWeapon } from "@/lib/collection-ownership";
import { NextRequest, NextResponse } from "next/server";
import { parseWeaponSetups, rememberSetup } from "@/lib/weapon-setups";
import { validWonderModule, validWonderFinish, validWonderKillEffect } from "@/lib/wonder-expansion";
import { parseSavedLoadouts, presetWonderEquipFields } from "@/lib/saved-loadouts";
import { EQUIPMENT, equipmentUnlocked } from "@/lib/equipment";
import { cosmeticById, cosmeticShopOwnership } from "@/lib/cosmetics";
import { db } from "@/lib/db";
import { attachmentsForWeaponSelection, emptyAttachmentMap } from "@/lib/loadout-attachments";
import { weaponChallengeProgress, weaponMasteryProgress, parseWeaponConditionStats } from "@/lib/armory-challenges";
import { skinChallengesForWeaponAndSkin } from "@/lib/armory-challenges";
import { buildProfileView, getOrCreatePlayer, safeWeaponId } from "@/lib/player-service";
import {
  WEAPONS,
  PLAYER_SKINS,
  activeMeleeWeaponId,
  isPrimaryWeaponCategory,
  weaponById,
  weaponAttachmentSlots,
  compatibleAttachments,
  WEAPON_CHALLENGES,
  WEAPON_SKINS,
  isStandardSkin,
  type AttachmentSlot,
} from "@/lib/game-data";
import { resolvePlayerKey } from "@/lib/auth";
import { canEquipSecondaryPrimary, DEFAULT_PERK_ID, perkById, perkUnlocked } from "@/lib/perks";

export const dynamic = "force-dynamic";

// GET /api/loadout?playerKey=...
export async function GET(req: NextRequest) {
  const qp = req.nextUrl.searchParams.get("playerKey") ?? undefined;
  const { playerKey } = await resolvePlayerKey(req, qp);
  if (!playerKey) return NextResponse.json({ error: "playerKey required" }, { status: 400 });
  const view = await buildProfileView(playerKey);
  return NextResponse.json(view?.loadout ?? null);
}

// Clean + validate an attachment map for a given weapon. Drops any attachment
// ids that aren't in a slot the weapon supports, aren't in the per-weapon
// compatibility list, or aren't owned for that weapon. Returns a JSON string
// suitable for the DB column.
function sanitizeAttachments(
  weaponId: string,
  raw: Record<string, string | null> | undefined,
  ownedForWeapon?: ReadonlySet<string>,
): string {
  const wdef = weaponById(weaponId);
  const supportedSlots = weaponAttachmentSlots(wdef);
  const cleaned: Record<AttachmentSlot, string | null> = emptyAttachmentMap();
  if (!raw) return JSON.stringify(cleaned);
  for (const slot of supportedSlots) {
    const id = raw[slot];
    if (!id) {
      cleaned[slot] = null;
      continue;
    }
    const allowed = compatibleAttachments(weaponId, slot as AttachmentSlot);
    if (allowed.includes(id) && (!ownedForWeapon || ownedForWeapon.has(id))) {
      cleaned[slot] = id;
    }
    // Keep null for incompatible or unowned ids; an old attachment can never
    // survive as a ghost optic when changing the weapon in the same loadout slot.
  }
  return JSON.stringify(cleaned);
}

// POST /api/loadout
// Body: { playerKey, primaryWeapon?, secondaryWeapon?, meleeWeapon?, weaponSkin?,
//         secondaryWeaponSkin?, meleeWeaponSkin?, playerSkin?,
//         attachments?, secondaryAttachments?, meleeAttachments? }
// Each field is optional; only provided fields are updated. Skins are per-weapon
// (like attachments) — weaponSkin applies to the primary, secondaryWeaponSkin to
// the secondary, meleeWeaponSkin to the melee slot.
export async function POST(req: NextRequest) {
  // Equipping a saved preset flows through this same validation/ownership path
  // as manual Armory changes. Preset content is always loaded from the DB.
  const rawBody = await req.json().catch(() => ({}));
  let body = rawBody;
  if (typeof rawBody.presetId === "string") {
    const { playerKey: ownerKey } = await resolvePlayerKey(req, rawBody.playerKey);
    if (!ownerKey) return NextResponse.json({ error: "playerKey required" }, { status: 400 });
    const owner = await getOrCreatePlayer(ownerKey);
    const preset = parseSavedLoadouts(owner.loadout?.savedLoadouts).find(p => p.id === rawBody.presetId);
    if (!preset) return NextResponse.json({ error: "Saved loadout not found" }, { status: 404 });
    // Presets remain usable if their archived melee choice is now disabled.
    // Keep the saved snapshot unchanged for possible future reactivation.
    body = {
      ...preset,
      ...presetWonderEquipFields(preset),
      meleeWeapon: activeMeleeWeaponId(preset.meleeWeapon),
      playerKey: rawBody.playerKey,
    };
  }
  const {
    playerKey: bodyKey,
    primaryWeapon,
    secondaryWeapon: requestedSecondaryWeapon,
    perkId,
    wonderWeaponId: requestedWonderWeaponId,
    meleeWeapon,
    equipmentId,
    weaponSkin,
    secondaryWeaponSkin,
    meleeWeaponSkin,
    playerSkin,
    attachments,
    secondaryAttachments,
    meleeAttachments,
    primaryReticle, secondaryReticle, primaryCharm, secondaryCharm,
  } = body as {
    playerKey?: string;
    primaryWeapon?: string;
    secondaryWeapon?: string;
    perkId?: string;
    wonderWeaponId?: string;
    meleeWeapon?: string;
    equipmentId?: string;
    weaponSkin?: string;
    secondaryWeaponSkin?: string;
    meleeWeaponSkin?: string;
    playerSkin?: string;
    attachments?: Record<string, string | null>;
    secondaryAttachments?: Record<string, string | null>;
    meleeAttachments?: Record<string, string | null>;
    primaryReticle?: string; secondaryReticle?: string; primaryCharm?: string; secondaryCharm?: string;
  };
  const { playerKey } = await resolvePlayerKey(req, bodyKey);
  if (!playerKey) return NextResponse.json({ error: "playerKey required" }, { status: 400 });
  const player = await getOrCreatePlayer(playerKey);
  if (!player) return NextResponse.json({ error: "player not found" }, { status: 404 });
  if (equipmentId !== undefined && !EQUIPMENT.some(item => item.id === equipmentId))
    return NextResponse.json({ error: "Unknown tactical equipment" }, { status: 400 });
  if (equipmentId !== undefined && !equipmentUnlocked(equipmentId, levelForXp(player.xp)))
    return NextResponse.json({ error: "Tactical equipment requires level " + EQUIPMENT.find(e => e.id === equipmentId)!.unlockLevel }, { status: 403 });

  // Level-gated passive unlocks: clients must explicitly identify the
  // selected perk when equipping a second primary. The server checks level.
  let selectedPerk = perkById(perkId ?? player.loadout?.perkId ?? DEFAULT_PERK_ID);
  const operationActRewards = (() => { try { const value=JSON.parse(player.operationsActRewards); return Array.isArray(value)?value.filter((id:unknown):id is string=>typeof id==="string"):[]; } catch { return []; } })();
  const selectedPerkUnlocked = perkUnlocked(selectedPerk.id, levelForXp(player.xp), operationActRewards.includes("act1_wonder_weapon_perk")?["wonder_weapon"]:[]);
  if (perkId && (selectedPerk.id !== perkId || !selectedPerkUnlocked)) {
    return NextResponse.json({ error: "Perk is locked until level " + selectedPerk.unlockLevel + " or completion of Operations Act 1" }, { status: 403 });
  }
  if (!selectedPerkUnlocked) selectedPerk = perkById(DEFAULT_PERK_ID);
  let wonderWeaponId = requestedWonderWeaponId ?? player.loadout?.wonderWeaponId ?? "";
  if (selectedPerk.id === "wonder_weapon") {
    const candidate = WEAPONS.find(w => w.id === wonderWeaponId);
    if (!candidate?.wonder || candidate.disabled) return NextResponse.json(
      { error: "Unlock and select a Wonder Weapon before equipping this perk" }, { status: 403 });
    const owned = await db.wonderUnlock.findUnique({ where: {
      playerId_weaponId: { playerId: player.id, weaponId: candidate.id },
    } });
    if (!owned) return NextResponse.json({ error: "This Wonder Weapon is not unlocked" }, { status: 403 });
  } else if (requestedWonderWeaponId) {
    const candidate = WEAPONS.find(w => w.id === requestedWonderWeaponId);
    if (!candidate?.wonder || candidate.disabled) wonderWeaponId = "";
    else {
      const owned = await db.wonderUnlock.findUnique({ where: {
        playerId_weaponId: { playerId: player.id, weaponId: candidate.id },
      } });
      if (!owned) wonderWeaponId = "";
    }
  }
  let secondaryWeapon = requestedSecondaryWeapon;
  // A perk-only update must also remove a now-ineligible second primary.
  // Pass the fallback through the normal attachment/skin/setup validation.
  const storedSecondary = weaponById(player.loadout?.secondaryWeapon ?? "pistol_side");
  if (secondaryWeapon === undefined && isPrimaryWeaponCategory(storedSecondary.category) &&
      (!canEquipSecondaryPrimary(selectedPerk.id, levelForXp(player.xp)) ||
       storedSecondary.id === (primaryWeapon ?? player.loadout?.primaryWeapon ?? "rifle_ar"))) {
    secondaryWeapon = "pistol_side";
  }
  // Validate weapon selections against the catalog and their slot constraints.
  const playerLevel = levelForXp(player.xp);
  const ownedWeaponIds = player.weaponUnlocks.map(u => u.weaponId);
  if (primaryWeapon !== undefined) {
    const w = WEAPONS.find((x) => x.id === primaryWeapon);
    if (!w) return NextResponse.json({ error: "unknown primaryWeapon" }, { status: 400 });
    if (w.disabled) return NextResponse.json({ error: "Weapon is temporarily disabled" }, { status: 403 });
    if (w.wonder) {
      return NextResponse.json({ error: "Wonder Weapons must be equipped in slot 4" }, { status: 403 });
    }
    if (!ownsWeapon(w, playerLevel, ownedWeaponIds)) {
      return NextResponse.json({ error: "Primary weapon must be unlocked or purchased first" }, { status: 403 });
    }
    if (!isPrimaryWeaponCategory(w.category)) {
      return NextResponse.json({ error: "primaryWeapon must be a primary-slot weapon" }, { status: 400 });
    }
  }
  if (secondaryWeapon !== undefined) {
    const w = WEAPONS.find((x) => x.id === secondaryWeapon);
    if (w?.disabled) return NextResponse.json({ error: "Weapon is temporarily disabled" }, { status: 403 });
    if (!w) return NextResponse.json({ error: "unknown secondaryWeapon" }, { status: 400 });
    if(w.wonder) return NextResponse.json({error:"Wonder Weapons must be equipped in slot 4"},{status:403});
    if (!ownsWeapon(w, playerLevel, ownedWeaponIds)) {
      return NextResponse.json({ error: "Secondary weapon must be unlocked or purchased first" }, { status: 403 });
    }
    const anotherPrimary = isPrimaryWeaponCategory(w.category);
    if (anotherPrimary && (!canEquipSecondaryPrimary(selectedPerk.id, playerLevel) || w.wonder ||
      w.id === (primaryWeapon ?? player.loadout?.primaryWeapon ?? "rifle_ar"))) {
      return NextResponse.json({ error: "Second primary requires Well Prepared (LVL 28), must be different from your first, and cannot be a Wonder Weapon" }, { status: 403 });
    }
    if (w.category === "melee") {
      return NextResponse.json({ error: "secondaryWeapon must be a pistol, PDW, launcher or a permitted second primary" }, { status: 400 });
    }
  }
  if (meleeWeapon !== undefined) {
    const w = WEAPONS.find((x) => x.id === meleeWeapon);
    if (!w) return NextResponse.json({ error: "unknown meleeWeapon" }, { status: 400 });
    if (w.disabled) return NextResponse.json({ error: "Weapon is temporarily disabled" }, { status: 403 });
    if (w.wonder) return NextResponse.json({ error: "Wonder Weapons must be equipped in slot 4" }, { status: 403 });
    if (w.category !== "melee") {
      return NextResponse.json({ error: "meleeWeapon must be a melee weapon" }, { status: 400 });
    }
    if (!ownsWeapon(w, playerLevel, ownedWeaponIds)) {
      return NextResponse.json({ error: "Melee weapon must be unlocked or purchased first" }, { status: 403 });
    }
  }

  // Attachment maps are tied to the weapon, not transferable across different
  // weapons occupying the same primary/secondary loadout slot. A switch with
  // no supplied map clears every attachment, including any old optic. Explicit
  // None selections are also persisted as real null values.
  // Snapshot previous selections before changing any slot. A weapon's saved
  // setup follows its weapon ID rather than the transient loadout slot.
  const setups=parseWeaponSetups(player.loadout?.weaponSetups);
  // Wonder options are persisted in the existing per-weapon setup JSON. Neither
  // a client-supplied module nor a finish is trusted without permanent ownership.
  const wonderCustomizeWeaponId=typeof body.wonderCustomizeWeaponId==="string"?body.wonderCustomizeWeaponId:"";
  const wonderFields=["wonderModuleId","wonderSkinId","wonderKillEffectId"] as const;
  const changingWonder=wonderFields.some(field=>body[field]!==undefined);
  if(changingWonder){
    const selected=WEAPONS.find(w=>w.id===wonderCustomizeWeaponId&&w.wonder&&!w.disabled);
    if(!selected)return NextResponse.json({error:"Choose an owned Wonder to customize"},{status:400});
    const owned=await db.wonderUnlock.findUnique({where:{playerId_weaponId:{
      playerId:player.id,weaponId:selected.id,
    }}});
    if(!owned)return NextResponse.json({error:"Wonder Weapon not unlocked"},{status:403});
    const purchases=await db.careerShopPurchase.findMany({where:{playerId:player.id,currency:"wonder"},select:{itemKey:true}});
    const keys=new Set(purchases.map(p=>p.itemKey));
    const picked=(field:typeof wonderFields[number])=>body[field]===undefined?undefined:typeof body[field]==="string"?body[field]:null;
    const moduleId=picked("wonderModuleId"),skinId=picked("wonderSkinId"),effectId=picked("wonderKillEffectId");
    if(moduleId===null||skinId===null||effectId===null||
      (moduleId!==undefined&&(!validWonderModule(selected.id,moduleId)||(moduleId!==""&&!keys.has("module_"+moduleId))))||
      (skinId!==undefined&&skinId!==""&&(!validWonderFinish(selected.id,skinId)||!keys.has(skinId+"_"+selected.id)))||
      (effectId!==undefined&&effectId!==""&&(!validWonderKillEffect(selected.id,effectId)||!keys.has(effectId+"_"+selected.id))))
      return NextResponse.json({error:"Purchase this Wonder customization before equipping it"},{status:403});
    const current=setups[selected.id]??{skin:"default",attachments:{sight:null,barrel:null,grip:null,magazine:null}};
    setups[selected.id]={...current,
      ...(moduleId!==undefined?{moduleId}:{ }),
      ...(skinId!==undefined?{skin:skinId}:{ }),
      ...(effectId!==undefined?{killEffectId:effectId}:{ }),
    };
  }
  if(player.loadout){
    rememberSetup(setups,player.loadout.primaryWeapon,player.loadout.weaponSkin,player.loadout.attachments);
    rememberSetup(setups,player.loadout.secondaryWeapon,player.loadout.secondaryWeaponSkin,player.loadout.secondaryAttachments);
    rememberSetup(setups,player.loadout.meleeWeapon,player.loadout.meleeWeaponSkin,player.loadout.meleeAttachments);
  }
  const ownedAttachmentsByWeapon = new Map<string, Set<string>>();
  for (const row of player.attachmentUnlocks) {
    let set = ownedAttachmentsByWeapon.get(row.weaponId);
    if (!set) {
      set = new Set<string>();
      ownedAttachmentsByWeapon.set(row.weaponId, set);
    }
    set.add(row.attachmentId);
  }
  const previousPrimary = safeWeaponId(player.loadout?.primaryWeapon ?? "rifle_ar");
  const selectedPrimary = safeWeaponId(primaryWeapon ?? previousPrimary);
  const primaryAtts = attachmentsForWeaponSelection(previousPrimary, selectedPrimary, attachments ?? (previousPrimary !== selectedPrimary ? setups[selectedPrimary]?.attachments : undefined));
  const attsJson = primaryAtts === undefined ? undefined : sanitizeAttachments(selectedPrimary, primaryAtts, ownedAttachmentsByWeapon.get(selectedPrimary) ?? new Set());

  const previousSecondary = safeWeaponId(player.loadout?.secondaryWeapon ?? "pistol_side");
  const selectedSecondary = safeWeaponId(secondaryWeapon ?? previousSecondary);
  const secondaryAtts = attachmentsForWeaponSelection(previousSecondary, selectedSecondary, secondaryAttachments ?? (previousSecondary !== selectedSecondary ? setups[selectedSecondary]?.attachments : undefined));
  const secAttsJson = secondaryAtts === undefined ? undefined : sanitizeAttachments(selectedSecondary, secondaryAtts, ownedAttachmentsByWeapon.get(selectedSecondary) ?? new Set());
  // Melee attachments: melee weapons don't take attachments — always "{}".
  // We still accept the field for API symmetry but persist an empty object.
  let melAttsJson: string | undefined;
  if (meleeAttachments !== undefined) {
    melAttsJson = "{}";
  }

  // If a weaponSkin is provided, ensure it's unlocked for the equipped primary.
  // If not, silently drop it (resolveLoadout will also fall back to "default").
  // Standard-tier skins unlock globally — check for ANY row for this skinId
  // (wildcard OR specific weaponId). Non-standard skins check the specific
  // (weaponId, skinId) pair only.
  // This validation runs PER-SLOT: the primary skin is checked against the
  // primary weapon, the secondary skin against the secondary weapon, etc.
  const sanitizeSkinForWeapon = async (skinId: string | undefined, weaponId: string): Promise<string | undefined> => {
    if (skinId === undefined || skinId === "default") return skinId;
    const skinDef = WEAPON_SKINS.find(s => s.id === skinId);
    if (!skinDef) return undefined;
    if (skinDef.prestige) {
      const prestige=await db.weaponPrestige.findUnique({where:{
        playerId_weaponId:{playerId:player.id,weaponId},
      }});
      if(skinDef.prestige==="toxic")return prestige ? skinId:undefined;
      // Eventide belongs to rank-5 Mastery, independent of Prestige.
      // Historical pre-split Prestige awards retain their Eventide entitlement.
      const progress=await db.weaponProgress.findUnique({where:{
        playerId_weaponId:{playerId:player.id,weaponId},
      }});
      return prestige?.legacyReward || weaponMasteryProgress(
        progress?.kills??0,progress?.headshots??0,weaponId,
      ).rank===5 ? skinId:undefined;
    }
    const owned = await db.skinUnlock.findUnique({
      where: { playerId_weaponId_skinId: { playerId: player.id, weaponId, skinId } },
    });
    // A completed challenge is only eligibility to buy, not permission to equip.
    if (owned) return skinId;
    // Legacy wildcard grants existed before paid per-weapon unlocks. Preserve
    // only if this specific weapon already completed its own skin challenge.
    const legacy = await db.skinUnlock.findUnique({
      where: { playerId_weaponId_skinId: { playerId: player.id, weaponId: "*", skinId } },
    });
    if (!legacy) return undefined;
    const stats = await db.weaponProgress.findUnique({
      where: { playerId_weaponId: { playerId: player.id, weaponId } },
    });
    return skinChallengesForWeaponAndSkin(weaponId, skinId).some(ch =>
      weaponChallengeProgress(ch, { kills: stats?.kills ?? 0, headshots: stats?.headshots ?? 0,
        conditionStats: parseWeaponConditionStats(stats?.conditionStats) }).completed,
    ) ? skinId : undefined;
  };
  const effectivePrimary = safeWeaponId(primaryWeapon ?? player.loadout?.primaryWeapon ?? "rifle_ar");
  const effectiveSecondary = safeWeaponId(secondaryWeapon ?? player.loadout?.secondaryWeapon ?? "pistol_side");
  const effectiveMelee = safeWeaponId(meleeWeapon ?? player.loadout?.meleeWeapon ?? "knife_tactical");
  const candidatePrimarySkin = await sanitizeSkinForWeapon(weaponSkin ?? (effectivePrimary!==previousPrimary ? setups[effectivePrimary]?.skin ?? "default" : undefined), effectivePrimary);
  const candidateSecondarySkin = await sanitizeSkinForWeapon(secondaryWeaponSkin ?? (effectiveSecondary!==previousSecondary ? setups[effectiveSecondary]?.skin ?? "default" : undefined), effectiveSecondary);
  const candidateMeleeSkin = await sanitizeSkinForWeapon(meleeWeaponSkin ?? (effectiveMelee!==(player.loadout?.meleeWeapon??"knife_tactical") ? setups[effectiveMelee]?.skin ?? "default" : undefined), effectiveMelee);
  // On a weapon swap, never retain the outgoing weapon's old skin if a
  // previously saved skin is now unowned or invalid.
  const sanitizedWeaponSkin=candidatePrimarySkin??(effectivePrimary!==previousPrimary?"default":undefined);
  const sanitizedSecondarySkin=candidateSecondarySkin??(effectiveSecondary!==previousSecondary?"default":undefined);
  const sanitizedMeleeSkin=candidateMeleeSkin??(effectiveMelee!==(player.loadout?.meleeWeapon??"knife_tactical")?"default":undefined);
  if (playerSkin !== undefined) {
    const def = PLAYER_SKINS.find(s => s.id === playerSkin);
    if (!def || !ownsOperativeSkin(def, levelForXp(player.xp),
      ["default", player.selectedSkin, ...player.playerSkinUnlocks.map(u => u.skinId)])) {
      return NextResponse.json({ error: "operator skin not owned" }, { status: 403 });
    }
  }

  // Validate all paid cosmetic choices before committing an updated loadout.
  const cosmeticSelections = { primaryReticle, secondaryReticle, primaryCharm, secondaryCharm };
  const selections = Object.entries(cosmeticSelections).filter(([, id]) => id !== undefined);
  if (selections.length) {
    const purchases = await db.careerShopPurchase.findMany({ where: { playerId: player.id }, select: { itemKey: true } });
    const owned = cosmeticShopOwnership(purchases.map(p => p.itemKey));
    for (const [field, id] of selections) {
      const kind = field.endsWith("Reticle") ? "reticle" : "charm";
      if (typeof id !== "string" || !cosmeticById(id, kind)) return NextResponse.json({ error: "Unknown cosmetic option" }, { status: 400 });
      if (!owned.includes(id)) return NextResponse.json({ error: "Buy this cosmetic in the Shop before equipping" }, { status: 403 });
    }
  }
  // Persist each newly chosen setup after ownership/compatibility checks,
  // preserving explicit None attachments and falling back to default when a
  // formerly owned skin is no longer available.
  rememberSetup(setups,effectivePrimary,sanitizedWeaponSkin??player.loadout?.weaponSkin??"default",
    attsJson??player.loadout?.attachments??"{}");
  rememberSetup(setups,effectiveSecondary,sanitizedSecondarySkin??player.loadout?.secondaryWeaponSkin??"default",
    secAttsJson??player.loadout?.secondaryAttachments??"{}");
  rememberSetup(setups,effectiveMelee,sanitizedMeleeSkin??player.loadout?.meleeWeaponSkin??"default",
    melAttsJson??player.loadout?.meleeAttachments??"{}");
  await db.loadout.upsert({
    where: { playerId: player.id },
    create: {
      playerId: player.id,
      primaryWeapon: primaryWeapon ?? "rifle_ar",
      secondaryWeapon: secondaryWeapon ?? "pistol_side",
      meleeWeapon: meleeWeapon ?? "knife_tactical",
      equipmentId: equipmentId ?? "frag",
      perkId: selectedPerk.id,
      wonderWeaponId,
      weaponSkin: sanitizedWeaponSkin ?? "default",
      secondaryWeaponSkin: sanitizedSecondarySkin ?? "default",
      meleeWeaponSkin: sanitizedMeleeSkin ?? "default",
      playerSkin: playerSkin ?? "default",
      primaryReticle: primaryReticle ?? "classic", secondaryReticle: secondaryReticle ?? "classic",
      primaryCharm: primaryCharm ?? "none",
      secondaryCharm: secondaryCharm ?? "none",
      cosmeticsMigrated: true,
      attachments: attsJson ?? "{}",
      secondaryAttachments: secAttsJson ?? "{}",
      meleeAttachments: melAttsJson ?? "{}",
      weaponSetups:JSON.stringify(setups),
    },
    update: {
      weaponSetups:JSON.stringify(setups),
      ...(primaryReticle !== undefined ? { primaryReticle } : {}),
      ...(secondaryReticle !== undefined ? { secondaryReticle } : {}),
      ...(primaryCharm !== undefined ? { primaryCharm } : {}),
      ...(secondaryCharm !== undefined ? { secondaryCharm } : {}),
      ...(selections.length ? { cosmeticsMigrated: true } : {}),
      ...(primaryWeapon !== undefined ? { primaryWeapon } : {}),
      ...(secondaryWeapon !== undefined ? { secondaryWeapon } : {}),
      ...(meleeWeapon !== undefined ? { meleeWeapon } : {}),
      ...(equipmentId !== undefined ? { equipmentId } : {}),
      perkId: selectedPerk.id,
      wonderWeaponId,
      ...(sanitizedWeaponSkin !== undefined ? { weaponSkin: sanitizedWeaponSkin } : {}),
      ...(sanitizedSecondarySkin !== undefined ? { secondaryWeaponSkin: sanitizedSecondarySkin } : {}),
      ...(sanitizedMeleeSkin !== undefined ? { meleeWeaponSkin: sanitizedMeleeSkin } : {}),
      ...(playerSkin !== undefined ? { playerSkin } : {}),
      ...(attsJson !== undefined ? { attachments: attsJson } : {}),
      ...(secAttsJson !== undefined ? { secondaryAttachments: secAttsJson } : {}),
      ...(melAttsJson !== undefined ? { meleeAttachments: melAttsJson } : {}),
    },
  });
  if (playerSkin !== undefined) {
    // The old Armory only stored the last selected operator, not every
    // purchase. Preserve this last known legacy entitlement before switching.
    if (player.selectedSkin !== "default") {
      await db.playerSkinUnlock.upsert({
        where: { playerId_skinId: { playerId: player.id, skinId: player.selectedSkin } },
        create: { playerId: player.id, skinId: player.selectedSkin },
        update: {},
      });
    }
    await db.player.update({ where: { id: player.id }, data: { selectedSkin: playerSkin } });
  }
  const view = await buildProfileView(playerKey);
  return NextResponse.json(view);
}
