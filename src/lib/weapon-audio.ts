import { WEAPON_OUTPUT_SCALE, createOutputPeakGuard } from "./audio-mix";
import { acquireSharedAudioContext, releaseSharedAudioContext } from "./shared-audio-context";

/**
 * VANGUARD OPS – recorded CC0 firearm reports plus procedural layers.
 * Two near-field gunshot takes per conventional pistol, SMG/PDW and shotgun
 * family, plus two rifle recordings, are bundled locally. Ambient tail,
 * mechanism and bass remain synthetic. Any unavailable assets fall back.
 * Call `unlock()` on a browser gesture: the first shot works immediately and
 * authentic reports begin after background decode completes.
 */

export type WeaponAcousticSpace = "outdoor" | "urban" | "indoor";

/** Cheap map-level acoustic proxy. Position-specific interiors can be added later. */
export function weaponAcousticSpace(mapId: string): WeaponAcousticSpace {
  if (mapId === "bunker" || mapId === "skybridge" || mapId === "orbital_nexus") return "indoor";
  if (["terminal", "arena_neon", "floodgate", "shipyard", "emberhold"].includes(mapId)) return "urban";
  return "outdoor";
}

export type WeaponSoundCategory =
  | "assault" | "smg" | "shotgun" | "dmr" | "sniper" | "lmg" | "pistol" | "pdw" | "melee" | "launcher";

type RecordedShotFamily = "p226" | "mp5" | "sg" | "rifle556" | "rifle762";
const RECORDED_REPORTS: Record<RecordedShotFamily, readonly string[]> = {
  p226: ["/audio/weapons/p226-report-0.wav.b64", "/audio/weapons/p226-report-1.wav.b64"],
  mp5: ["/audio/weapons/mp5-report-0.wav.b64", "/audio/weapons/mp5-report-1.wav.b64"],
  sg: ["/audio/weapons/sg-report-0.wav.b64", "/audio/weapons/sg-report-1.wav.b64"],
  rifle556: ["/audio/weapons/rifle_556.mp3.b64"],
  rifle762: ["/audio/weapons/rifle_762.mp3.b64"],
};

/** Model names are archetype labels, never claims that a given game gun is the recorded firearm. */
export function recordedFamilyFor(category: WeaponSoundCategory, weaponId?: string): RecordedShotFamily | null {
  if (weaponId?.startsWith("wonder_") ||
    ["rifle_electron", "pistol_arc", "crossbow_reclaimer"].includes(weaponId ?? "")) return null;
  // A .50-calibre hand cannon must not be an up-pitched 9 mm pistol.
  if (weaponId === "pistol_magnum") return "rifle762";
  if (category === "pistol") return "p226";
  if (category === "smg" || category === "pdw") return "mp5";
  if (category === "shotgun") return "sg";
  if (category === "assault") return weaponId === "rifle_falcon" ? "rifle762" : "rifle556";
  // One isolated rifle impulse, not a full automatic clip.
  if (category === "dmr" || category === "sniper") return "rifle762";
  // LMGs use a short, mid-calibre transient with their OWN receiver/body layers.
  if (category === "lmg") return "rifle556";
  return null;
}

/** The bundled rifle source is sometimes a short burst, never a one-shot recording.
 * Gate it to the direct transient and build the weapon's own acoustic tail.
 * Automatic guns must not stack full-length reports 8–16 times a second.
 * This recipe is pure so sound identities can be regression-tested without Web Audio.
 */
export function resolveRecordedMix(category: WeaponSoundCategory, weaponId?: string) {
  const family = recordedFamilyFor(category, weaponId);
  const isMagnum = weaponId === "pistol_magnum";
  const isRevolver = weaponId === "pistol_bastion";
  const isAnnihilator = weaponId === "sniper_heavy";
  const isHeavyDMR = weaponId === "dmr_heavy";
  const isAutomaticShotgun = weaponId === "shotgun_auto";
  const profile = {
    assault: { duration: .108, rate: 1, gain: .70, synthetic: .35, body: .65, cutoff: 11500 },
    smg:     { duration: .063, rate: 1, gain: .65, synthetic: .32, body: .58, cutoff: 10500 },
    pdw:     { duration: .061, rate: 1, gain: .62, synthetic: .31, body: .57, cutoff: 10800 },
    shotgun: { duration: .192, rate: 1, gain: .91, synthetic: .76, body: 1.04, cutoff: 11500 },
    dmr:     { duration: .094, rate: 1, gain: .79, synthetic: .66, body: .91, cutoff: 9800 },
    sniper:  { duration: .105, rate: 1, gain: .88, synthetic: .62, body: 1.10, cutoff: 9000 },
    lmg:     { duration: .055, rate: 1, gain: .50, synthetic: .34, body: .64, cutoff: 7400 },
    pistol:  { duration: .124, rate: 1, gain: .73, synthetic: .43, body: .66, cutoff: 10500 },
    melee:   { duration: .08, rate: 1, gain: .2, synthetic: 1, body: 1, cutoff: 8500 },
    launcher:{ duration: .15, rate: 1, gain: .65, synthetic: .75, body: 1, cutoff: 7500 },
  }[category];
  if (isMagnum) return { family, ...profile, duration: .090, rate: .94, gain: .91, synthetic: .72, body: 1.08, cutoff: 7900 };
  if (isRevolver) return { family, ...profile, duration: .133, rate: .84, gain: .80, synthetic: .68, body: .98, cutoff: 7800 };
  if (isAnnihilator) return { family, ...profile, duration: .107, gain: .96, synthetic: .87, body: 1.27, cutoff: 8000 };
  if (isHeavyDMR) return { family, ...profile, duration: .091, gain: .83, synthetic: .74, body: 1.03, cutoff: 9400 };
  if (isAutomaticShotgun) return { family, ...profile, duration: .128, gain: .79, synthetic: .64, body: .90 };
  return { family, ...profile };
}

interface SoundProfile {
  bodyHz: number;
  bodyEndHz: number;
  bodySeconds: number;
  noiseHz: number;
  noiseQ: number;
  noiseSeconds: number;
  bodyLevel: number;
  noiseLevel: number;
  bodyType: OscillatorType;
  filter: BiquadFilterType;
}

// Spectral shape and duration, not just volume/pitch, distinguish each class.
const PROFILES: Record<WeaponSoundCategory, SoundProfile> = {
  assault: { bodyHz: 155, bodyEndHz: 63, bodySeconds: 0.135, noiseHz: 2450, noiseQ: 0.65, noiseSeconds: 0.120, bodyLevel: 0.75, noiseLevel: 0.65, bodyType: "triangle", filter: "bandpass" },
  smg:     { bodyHz: 280, bodyEndHz: 125, bodySeconds: 0.073, noiseHz: 3600, noiseQ: 0.65, noiseSeconds: 0.075, bodyLevel: 0.42, noiseLevel: 0.67, bodyType: "square", filter: "highpass" },
  // Keep the primary shotgun blast open and brief. A long 1.5 kHz lowpass
  // used to bury the muzzle report under a soft, suppressed-sounding boom.
  shotgun: { bodyHz: 116, bodyEndHz: 45, bodySeconds: 0.205, noiseHz: 480, noiseQ: 0.50, noiseSeconds: 0.155, bodyLevel: 0.78, noiseLevel: 0.95, bodyType: "sawtooth", filter: "highpass" },
  dmr:     { bodyHz: 173, bodyEndHz: 66, bodySeconds: 0.175, noiseHz: 2650, noiseQ: 1.00, noiseSeconds: 0.245, bodyLevel: 0.86, noiseLevel: 0.75, bodyType: "sawtooth", filter: "bandpass" },
  sniper:  { bodyHz: 82, bodyEndHz: 28, bodySeconds: 0.425, noiseHz: 1850, noiseQ: 0.68, noiseSeconds: 0.380, bodyLevel: 1.08, noiseLevel: 0.98, bodyType: "triangle", filter: "bandpass" },
  lmg:     { bodyHz: 124, bodyEndHz: 45, bodySeconds: 0.113, noiseHz: 1720, noiseQ: 0.65, noiseSeconds: 0.095, bodyLevel: 0.94, noiseLevel: 0.82, bodyType: "sawtooth", filter: "bandpass" },
  pistol: { bodyHz: 325, bodyEndHz: 128, bodySeconds: 0.104, noiseHz: 3900, noiseQ: 0.75, noiseSeconds: 0.090, bodyLevel: 0.50, noiseLevel: 0.77, bodyType: "triangle", filter: "highpass" },
  pdw: { bodyHz: 295, bodyEndHz: 112, bodySeconds: 0.077, noiseHz: 4100, noiseQ: 0.68, noiseSeconds: 0.075, bodyLevel: 0.44, noiseLevel: 0.7, bodyType: "square", filter: "highpass" },
  melee:   { bodyHz: 780, bodyEndHz: 350, bodySeconds: 0.112, noiseHz: 1350, noiseQ: 0.80, noiseSeconds: 0.185, bodyLevel: 0.14, noiseLevel: 0.39, bodyType: "sine", filter: "bandpass" },
  launcher:{ bodyHz: 71, bodyEndHz: 26, bodySeconds: 0.350, noiseHz: 930, noiseQ: 0.65, noiseSeconds: 0.485, bodyLevel: 1.05, noiseLevel: 0.83, bodyType: "sawtooth", filter: "lowpass" },
};

// Dedicated spectral signatures for experimental mechanisms. `play` already
// receives weaponId for local, remote player and bot shots, so no new events are
// needed. These profiles deliberately differ from their conventional classes.
const SPECIAL_PROFILES: Record<string, SoundProfile> = {
  // Mauler CS: fast, hard semi-auto action rather than the longer pump blast.
  shotgun_combat: {
    bodyHz: 148, bodyEndHz: 62, bodySeconds: .155,
    noiseHz: 570, noiseQ: .48, noiseSeconds: .125,
    bodyLevel: .68, noiseLevel: 1.08, bodyType: "sawtooth", filter: "highpass",
  },
  rifle_electron: {
    bodyHz: 1070, bodyEndHz: 215, bodySeconds: .165,
    noiseHz: 4500, noiseQ: 1.8, noiseSeconds: .105,
    bodyLevel: .36, noiseLevel: .24, bodyType: "sawtooth", filter: "bandpass",
  },
  crossbow_reclaimer: {
    bodyHz: 480, bodyEndHz: 85, bodySeconds: .19,
    noiseHz: 1950, noiseQ: 2.1, noiseSeconds: .055,
    bodyLevel: .22, noiseLevel: .18, bodyType: "triangle", filter: "bandpass",
  },
  pistol_bastion: {
    // Full-power .45: heavy pressure tail and a distinct hammer crack.
    bodyHz: 146, bodyEndHz: 46, bodySeconds: .255,
    noiseHz: 2170, noiseQ: .60, noiseSeconds: .185,
    bodyLevel: .98, noiseLevel: .95, bodyType: "sawtooth", filter: "highpass",
  },
  pistol_magnum: {
    bodyHz: 130, bodyEndHz: 46, bodySeconds: .245,
    noiseHz: 1850, noiseQ: .53, noiseSeconds: .19,
    bodyLevel: .96, noiseLevel: .88, bodyType: "sawtooth", filter: "highpass",
  },
  sniper_heavy: {
    bodyHz: 68, bodyEndHz: 24, bodySeconds: .48,
    noiseHz: 1390, noiseQ: .6, noiseSeconds: .37,
    bodyLevel: 1.22, noiseLevel: 1.04, bodyType: "sawtooth", filter: "bandpass",
  },
  dmr_heavy: {
    bodyHz: 140, bodyEndHz: 49, bodySeconds: .22,
    noiseHz: 2050, noiseQ: .84, noiseSeconds: .18,
    bodyLevel: 1.01, noiseLevel: .92, bodyType: "sawtooth", filter: "bandpass",
  },
  lmg_heavy: {
    bodyHz: 117, bodyEndHz: 47, bodySeconds: .12,
    noiseHz: 1580, noiseQ: .7, noiseSeconds: .10,
    bodyLevel: .91, noiseLevel: .85, bodyType: "sawtooth", filter: "bandpass",
  },
  wonder_turret: {
    // Servo-driven twin barrels: sharp motorised mechanical snap, not a rifle.
    bodyHz: 330, bodyEndHz: 115, bodySeconds: .067,
    noiseHz: 3900, noiseQ: .83, noiseSeconds: .055,
    bodyLevel: .37, noiseLevel: .76, bodyType: "square", filter: "highpass",
  },
  pistol_arc: {
    bodyHz: 1750, bodyEndHz: 145, bodySeconds: .115,
    noiseHz: 6200, noiseQ: 1.8, noiseSeconds: .14,
    bodyLevel: .43, noiseLevel: .31, bodyType: "sawtooth", filter: "highpass",
  },
  wonder_hellfire: {
    // Long, overlapping pressurized combustion wash. No tonal firearm
    // body or muzzle transient; the gradual noise envelope sounds like fire.
    bodyHz: 100, bodyEndHz: 100, bodySeconds:.48,noiseHz:1050,
    noiseQ:.48,noiseSeconds:.56,bodyLevel:0,noiseLevel:.38,
    bodyType:"sine",filter:"lowpass",
  },
};

/** Non-ballistic Wonders need an identifiable envelope even without a model in
 * view. These use the existing bounded voice pool and spatial attenuation. */
const wonderProfile = (bodyHz: number, endHz: number, seconds: number,
  noiseHz = 1200, bodyType: OscillatorType = "sine"): SoundProfile => ({
  bodyHz, bodyEndHz: endHz, bodySeconds: seconds, noiseHz, noiseQ: 1.3,
  noiseSeconds: seconds * .7, bodyLevel: .48, noiseLevel: .28,
  bodyType, filter: "bandpass",
});
const WONDER_PROFILES: Record<string, SoundProfile> = {
  wonder_singularity: wonderProfile(210, 28, .42),
  wonder_corrosion: wonderProfile(430, 75, .24, 850, "triangle"),
  wonder_deadlock: wonderProfile(920, 390, .095, 4200, "square"),
  wonder_stormweaver: wonderProfile(1900, 180, .18, 6000, "sawtooth"),
  wonder_bogfather: wonderProfile(180, 52, .30, 580, "triangle"),
  wonder_cluster: wonderProfile(98, 32, .26, 1550, "triangle"),
  wonder_phasebreaker: wonderProfile(2400, 130, .28, 4900, "sawtooth"),
  wonder_chrono: wonderProfile(660, 1320, .25, 2400),
  wonder_seismic: wonderProfile(85, 24, .38, 750, "triangle"),
  wonder_phantom: wonderProfile(1240, 620, .12, 3200),
  wonder_whiteout: wonderProfile(740, 280, .19, 7100, "triangle"),
  wonder_ripper: wonderProfile(540, 160, .22, 2800, "sawtooth"),
  wonder_juggernaut: wonderProfile(220, 440, .32, 1100, "square"),
  wonder_harbinger: wonderProfile(1450, 1050, .085, 5100, "square"),
};
export function resolveWeaponSoundProfile(category: WeaponSoundCategory, weaponId?: string): Readonly<SoundProfile> {
  return SPECIAL_PROFILES[weaponId ?? ""] ?? WONDER_PROFILES[weaponId ?? ""] ?? PROFILES[category];
}


/**
 * An unsuppressed gun needs a separate, very fast broadband muzzle crack and
 * a short low-frequency pressure pulse. The older band-limited noise/body
 * pair alone made even bare muzzles resemble suppressed shots.
 *
 * Keep these separate from the tonal signatures: the impact is quick and dry,
 * while the existing profile controls the caliber / mechanical tail.
 */
interface ImpactProfile {
  crackHz: number;
  crackSeconds: number;
  crackLevel: number;
  punchHz: number;
  punchSeconds: number;
  punchLevel: number;
}

const IMPACTS: Record<WeaponSoundCategory, ImpactProfile> = {
  assault:  { crackHz: 1650, crackSeconds: .019, crackLevel: 1.00, punchHz: 76, punchSeconds: .095, punchLevel: .52 },
  smg:      { crackHz: 2300, crackSeconds: .013, crackLevel: .94, punchHz: 106, punchSeconds: .055, punchLevel: .32 },
  shotgun:  { crackHz: 1580, crackSeconds: .020, crackLevel: 1.50, punchHz: 56, punchSeconds: .174, punchLevel: .94 },
  dmr:      { crackHz: 1700, crackSeconds: .025, crackLevel: 1.16, punchHz: 72, punchSeconds: .125, punchLevel: .66 },
  sniper:   { crackHz: 1150, crackSeconds: .039, crackLevel: 1.36, punchHz: 54, punchSeconds: .240, punchLevel: 1.00 },
  lmg:      { crackHz: 1550, crackSeconds: .019, crackLevel: 1.04, punchHz: 70, punchSeconds: .115, punchLevel: .68 },
  pistol:   { crackHz: 2150, crackSeconds: .017, crackLevel: 1.00, punchHz: 94, punchSeconds: .065, punchLevel: .35 },
  pdw:      { crackHz: 2550, crackSeconds: .012, crackLevel: .98, punchHz: 108, punchSeconds: .052, punchLevel: .30 },
  melee:    { crackHz: 1900, crackSeconds: .010, crackLevel: 0, punchHz: 120, punchSeconds: .050, punchLevel: 0 },
  launcher: { crackHz: 950, crackSeconds: .028, crackLevel: .60, punchHz: 46, punchSeconds: .245, punchLevel: 1.00 },
};

// Preserve the synthetic identity of sci-fi weapons and the quiet crossbow;
// they should not inherit a conventional firearm's sharp muzzle report.
const SPECIAL_IMPACTS: Record<string, ImpactProfile> = {
  shotgun_combat:    { crackHz: 1800, crackSeconds: .014, crackLevel: 1.78, punchHz: 82, punchSeconds: .098, punchLevel: .62 },
  rifle_electron:     { crackHz: 3500, crackSeconds: .017, crackLevel: .32, punchHz: 115, punchSeconds: .080, punchLevel: .18 },
  crossbow_reclaimer: { crackHz: 2600, crackSeconds: .009, crackLevel: .12, punchHz: 105, punchSeconds: .045, punchLevel: .10 },
  pistol_bastion:    { crackHz: 1630, crackSeconds: .034, crackLevel: 1.46, punchHz: 61, punchSeconds: .205, punchLevel: .98 },
  pistol_magnum:    { crackHz: 1420, crackSeconds: .034, crackLevel: 1.60, punchHz: 58, punchSeconds: .220, punchLevel: 1.08 },
  sniper_heavy:     { crackHz: 920, crackSeconds: .039, crackLevel: 1.72, punchHz: 40, punchSeconds: .44, punchLevel: 1.56 },
  dmr_heavy:        { crackHz: 1550, crackSeconds: .027, crackLevel: 1.27, punchHz: 64, punchSeconds: .16, punchLevel: .85 },
  lmg_heavy:        { crackHz: 1450, crackSeconds: .014, crackLevel: 1.10, punchHz: 67, punchSeconds: .092, punchLevel: .71 },
  wonder_turret:    { crackHz: 2700, crackSeconds: .010, crackLevel: .65, punchHz: 115, punchSeconds: .050, punchLevel: .24 },
  pistol_arc:        { crackHz: 4100, crackSeconds: .016, crackLevel: .44, punchHz: 125, punchSeconds: .055, punchLevel: .15 },
  wonder_hellfire:   { crackHz: 140, crackSeconds: .005, crackLevel: 0, punchHz: 80, punchSeconds: .005, punchLevel: 0 },
};

/**
 * Bore / velocity character per cartridge family.
 *
 * A real muzzle report scales mainly with bore area and exit pressure, not with
 * a "weapon class": a 9 mm pistol is short and bright, a 7.62 rifle adds a
 * heavier low thump and a longer ring, and a .50 BMG is a wall of low pressure.
 * These values drive the pressure pulse, the supersonic crack and the length of
 * the room tail for every conventional gun, so calibres no longer share one
 * generic class character.
 */
type CaliberId =
  | "9mm" | "45acp" | "50ae" | "46pdw" | "556"
  | "762x39" | "762nato" | "338" | "50bmg" | "12ga";

interface CaliberTone {
  punchHz: number;      // pressure pulse centre (lower = bigger bore)
  punchLevel: number;
  punchSeconds: number;
  crackHz: number;      // supersonic transient highpass corner
  crackLevel: number;
  tailScale: number;    // bigger charges ring longer
}

const CALIBERS: Record<CaliberId, CaliberTone> = {
  "9mm":     { punchHz: 96, punchLevel: .34, punchSeconds: .062, crackHz: 2350, crackLevel: .92, tailScale: .85 },
  "45acp":   { punchHz: 74, punchLevel: .48, punchSeconds: .085, crackHz: 1780, crackLevel: .98, tailScale: .95 },
  "46pdw":   { punchHz: 112, punchLevel: .28, punchSeconds: .050, crackHz: 2580, crackLevel: .95, tailScale: .80 },
  "556":     { punchHz: 82, punchLevel: .54, punchSeconds: .096, crackHz: 1900, crackLevel: 1.06, tailScale: 1.00 },
  "762x39":  { punchHz: 68, punchLevel: .74, punchSeconds: .122, crackHz: 1520, crackLevel: 1.02, tailScale: 1.15 },
  "762nato": { punchHz: 61, punchLevel: .86, punchSeconds: .145, crackHz: 1420, crackLevel: 1.08, tailScale: 1.25 },
  "338":     { punchHz: 50, punchLevel: 1.06, punchSeconds: .205, crackHz: 1180, crackLevel: 1.22, tailScale: 1.50 },
  "50ae":    { punchHz: 57, punchLevel: 1.08, punchSeconds: .215, crackHz: 1400, crackLevel: 1.60, tailScale: 1.35 },
  "12ga":    { punchHz: 56, punchLevel: .97, punchSeconds: .180, crackHz: 1580, crackLevel: 1.48, tailScale: 1.30 },
  "50bmg":   { punchHz: 40, punchLevel: 1.55, punchSeconds: .430, crackHz: 900, crackLevel: 1.72, tailScale: 1.90 },
};

/** Cartridge each conventional weapon actually fires, by bore family. */
const WEAPON_CALIBERS: Record<string, CaliberId> = {
  pistol_side: "9mm", pistol_burst: "9mm", pistol_ghost: "9mm", pistol_machine: "9mm",
  pistol_bastion: "45acp", pistol_magnum: "50ae",
  pdw_mamba: "9mm", pdw_sentinel: "45acp", smg_vector: "46pdw", smg_kp: "9mm", smg_compact: "9mm",
  rifle_ar: "556", rifle_burst: "556", rifle_hydra: "556", rifle_falcon: "762nato", rifle_heavy: "762nato",
  dmr_cyclone: "556", dmr_scout: "762nato", dmr_dm: "762nato", dmr_heavy: "338", dmr_whisper: "338",
  sniper_scout: "762nato", sniper_lr: "338", sniper_heavy: "50bmg",
  lmg_light: "556", lmg_hv: "762nato", lmg_heavy: "762nato",
  shotgun_br: "12ga", shotgun_combat: "12ga", shotgun_auto: "12ga",
};

export function caliberFor(weaponId?: string): CaliberTone | null {
  const id = weaponId ? WEAPON_CALIBERS[weaponId] : undefined;
  return id ? CALIBERS[id] : null;
}

/** Open, broadband combustion blast that follows the first muzzle snap.
 * A separate short report is necessary: tonal bass and band-limited hiss alone
 * still sound like an oversized suppressor, particularly on the Mauler CS.
 */
interface BlastProfile {
  highpassHz: number;
  lowpassHz: number;
  seconds: number;
  level: number;
}
const SHOTGUN_BLAST: BlastProfile = { highpassHz: 180, lowpassHz: 11500, seconds: .145, level: 1.25 };
const MAULER_BLAST: BlastProfile = { highpassHz: 245, lowpassHz: 12000, seconds: .110, level: 1.62 };

/** Pure acoustic calculations, also used by regression tests. */
export function resolveShotAcoustics(
  category: WeaponSoundCategory,
  options: { weaponId?: string; suppressed?: boolean; distance?: number; volume?: number; aiming?: boolean; environment?: WeaponAcousticSpace } = {},
) {
  const wonderProfile = WONDER_PROFILES[options.weaponId ?? ""];
  const impact = SPECIAL_IMPACTS[options.weaponId ?? ""] ?? (wonderProfile ? {
    crackHz: wonderProfile.noiseHz, crackSeconds: .012, crackLevel: .16,
    punchHz: Math.min(130, wonderProfile.bodyEndHz), punchSeconds: .06, punchLevel: .18,
  } : IMPACTS[category]);
  const blast = options.weaponId === "shotgun_combat" ? MAULER_BLAST
    : category === "shotgun" && !options.weaponId?.startsWith("wonder_") ? SHOTGUN_BLAST : null;
  const suppressed = !!options.suppressed && category !== "melee";
  const distance = Math.max(0, options.distance ?? 0);
  const attenuation = distance >= 90 ? 0 : Math.pow(1 / (1 + distance * .046), 1.35)
    * Math.max(0, 1 - Math.pow(distance / 90, 3));
  const level = (suppressed ? .48 : 1) * attenuation
    * Math.min(1.2, Math.max(0, options.volume ?? 1));
  // Conventional bare muzzles have both a heavier pressure kick and a
  // brighter transient. Keep these boosts OUT of suppressed and experimental
  // electronic/quiet weapons so the silencer remains meaningfully muffled.
  const conventional = category !== "melee" &&
    !["rifle_electron", "crossbow_reclaimer", "pistol_arc", "wonder_hellfire"].includes(options.weaponId ?? "") &&
    (!options.weaponId?.startsWith("wonder_") || options.weaponId === "wonder_turret");
  const bassBoost = conventional && !suppressed ? 1.9 : 1;
  const trebleBoost = conventional && !suppressed ? 1.26 : 1;
  const space = options.environment ?? "outdoor";
  // Dry report and weapon action supply the missing midrange texture. The
  // mechanism is deliberately audible on a suppressor, not loud broadband fire.
  const reportSize: Partial<Record<WeaponSoundCategory, number>> = {
    assault: .65, smg: .47, shotgun: .9, dmr: .77, sniper: .88,
    lmg: .8, pistol: .49, pdw: .45, launcher: .65,
  };
  const mechanicalSize: Partial<Record<WeaponSoundCategory, number>> = {
    assault: .23, smg: .2, shotgun: .34, dmr: .28, sniper: .39,
    lmg: .32, pistol: .22, pdw: .20, launcher: .12,
  };
  const isTurret = options.weaponId === "wonder_turret";
  const nonBallistic = category === "melee" ||
    ["rifle_electron", "pistol_arc", "wonder_hellfire", "crossbow_reclaimer"].includes(options.weaponId ?? "") ||
    (!!options.weaponId?.startsWith("wonder_") && !isTurret);
  // Cartridge character outranks the generic class numbers for real firearms:
  // the same 5.56 round sounds identical out of a carbine, a DMR or an LMG, and
  // the punch/crack/tail all follow bore size and muzzle velocity instead.
  const caliber = nonBallistic ? null : caliberFor(options.weaponId);
  const tailScale = caliber ? caliber.tailScale : 1;
  return {
    level,
    suppressed,
    // Active noise reduction: a suppressor removes the muzzle blast and most
    // highs, so only the low-frequency gas signature and the action survive.
    gasLevel: caliber && suppressed ? level * .55 : 0,
    gasHz: caliber ? Math.max(240, caliber.punchHz * 3.4) : 0,
    gasSeconds: caliber ? Math.min(.16, caliber.punchSeconds * .8) : 0,
    // Close unsuppressed shots stay OPEN; only suppressors and distance roll off highs.
    cutoffHz: suppressed ? Math.max(650, 1400 - distance * 9)
      : distance > 7 ? Math.max(1700, 8500 - distance * 85) : null,
    crackHz: caliber ? caliber.crackHz : impact.crackHz,
    crackSeconds: caliber ? Math.max(.010, caliber.punchSeconds * .18) : impact.crackSeconds,
    crackLevel: (caliber ? caliber.crackLevel : impact.crackLevel) * level * (suppressed ? .06 : trebleBoost),
    punchHz: caliber ? caliber.punchHz : impact.punchHz,
    punchSeconds: caliber ? caliber.punchSeconds : impact.punchSeconds,
    punchLevel: (caliber ? caliber.punchLevel : impact.punchLevel) * level * (suppressed ? .55 : bassBoost),
    blastHighpassHz: blast?.highpassHz ?? 0,
    blastLowpassHz: blast?.lowpassHz ?? 0,
    blastSeconds: blast?.seconds ?? 0,
    blastLevel: (blast?.level ?? 0) * level * (suppressed ? .09 : 1.12),
    // Keep the report distinct from the thin broadband transient.
    reportLevel: (nonBallistic ? 0 : isTurret ? .22 : reportSize[category] ?? 0) * level * (suppressed ? .045 : 1),
    reportSeconds: category === "sniper" || category === "shotgun" ? .078 : .051,
    mechanicalLevel: (nonBallistic ? (options.weaponId === "crossbow_reclaimer" ? .13 : 0) : isTurret ? .28 : mechanicalSize[category] ?? 0)
      * level * (suppressed ? 1.45 : 1),
    mechanicalHz: isTurret ? 4150 : options.weaponId === "pistol_bastion" ? 1150 : options.weaponId === "pistol_magnum" ? 1680 : category === "shotgun" ? 2450 : category === "sniper" ? 1770 : category === "lmg" ? 1330 : 3200,
    mechanicalDelay: isTurret ? .012 : options.weaponId === "pistol_bastion" ? .047 : options.weaponId === "pistol_magnum" ? .06 : category === "shotgun" ? .115 : category === "sniper" ? .086 : .022,
    // Early reflections: a real space answers with several discrete bounces,
    // not one blurred tap. Enclosures slap back fast and bright; open ground
    // returns late, dull and quiet. Every tap keeps the room under the report.
    reflections: (nonBallistic ? [] : (isTurret
      ? [{ delay: .02, level: .05, hz: 2200, seconds: .12 }]
      : (space === "indoor"
        ? [{ delay: .011, level: .30, hz: 3200, seconds: .10 },
           { delay: .027, level: .22, hz: 2300, seconds: .15 },
           { delay: .048, level: .15, hz: 1700, seconds: .21 }]
        : space === "urban"
          ? [{ delay: .032, level: .22, hz: 2400, seconds: .16 },
             { delay: .070, level: .16, hz: 1850, seconds: .25 },
             { delay: .115, level: .10, hz: 1350, seconds: .34 }]
          : [{ delay: .058, level: .14, hz: 1600, seconds: .24 },
             { delay: .125, level: .09, hz: 1100, seconds: .36 },
             { delay: .220, level: .055, hz: 820, seconds: .50 }])))
      .map(tap => ({
        ...tap,
        seconds: tap.seconds * tailScale * (category === "sniper" ? 1.25 : 1),
        level: tap.level * level * (suppressed ? .18 : 1) * (category === "sniper" ? 1.3 : 1),
      })),
  };
}

// Small stable offset means individual weapons in the same class still have
// slightly different timbres without randomising their identity each shot.
function weaponPitch(weaponId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < weaponId.length; i++) {
    hash ^= weaponId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 0.94 + ((hash >>> 0) % 121) / 1000; // 0.940 ... 1.060
}

export class WeaponAudio {
  private ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private feedbackOutput: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume: number;
  private feedbackVolume: number;
  private activeVoices = 0;
  private readonly maxVoices = 32;
  private lastFlameHissAt = -Infinity; // prevent Web Audio overload during bot-heavy firefights
  private lastLocalTailAt = -Infinity; // first-person reflections outrank remote volleys
  private lastRemoteTailAt = -Infinity;
  private recordingLoadStarted = false;
  private recordings: Partial<Record<RecordedShotFamily, { buffer: AudioBuffer; onset: number }[]>> = {};
  private disposed = false;

  constructor(masterVolume = 70) {
    this.volume = Math.min(100, Math.max(0, masterVolume));
    this.feedbackVolume = this.volume;
  }

  setVolume(masterVolume: number): void {
    this.volume = Math.min(100, Math.max(0, masterVolume));
    if (this.ctx && this.output) {
      this.output.gain.setTargetAtTime((this.volume / 100) * WEAPON_OUTPUT_SCALE, this.ctx.currentTime, 0.012);
    }
  }

  /** Independent elimination chimes: muting weapons cannot mute hit feedback. */
  setFeedbackVolume(volume: number): void {
    this.feedbackVolume = Math.min(100, Math.max(0, volume));
    if (this.ctx && this.feedbackOutput)
      this.feedbackOutput.gain.setTargetAtTime((this.feedbackVolume / 100) * WEAPON_OUTPUT_SCALE, this.ctx.currentTime, 0.012);
  }

  /** Locate the FIRST direct blast in a recording, avoiding MP3 encoder
   * padding and quiet leading frames. Never use later bursts as the shot.
   */
  private firstTransientOnset(buffer: AudioBuffer): number {
    const samples = buffer.getChannelData(0);
    const limit = Math.min(samples.length, Math.floor(buffer.sampleRate * .45));
    let peak = 0;
    for (let i = 0; i < limit; i++) peak = Math.max(peak, Math.abs(samples[i]));
    if (peak < .005) return 0;
    const threshold = Math.max(.008, peak * .20);
    for (let i = 0; i < limit; i++) {
      if (Math.abs(samples[i]) >= threshold) return Math.max(0, i / buffer.sampleRate - .005);
    }
    return 0;
  }

  /** Decode tiny, locally served CC0 reports exactly once per active sound context.
   * No shot ever blocks on fetch/decode; failed files transparently use synthesis. */
  private async loadRecordings(ctx: AudioContext): Promise<void> {
    await Promise.all((Object.entries(RECORDED_REPORTS) as [RecordedShotFamily, readonly string[]][])
      .map(async ([family, paths]) => {
        const buffers = await Promise.all(paths.map(async (path): Promise<AudioBuffer | null> => {
          try {
            const response = await fetch(path, { cache: "force-cache" });
            if (!response.ok) return null;
            const encoded = (await response.text()).replace(/\s/g, "");
            // The repository stores these as ASCII base64 WAVs, keeping the original
            // CC0 samples lossless without relying on binary GitHub connector writes.
            const raw = atob(encoded);
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            return await ctx.decodeAudioData(bytes.buffer);
          } catch {
            return null;
          }
        }));
        if (!this.disposed && this.ctx === ctx) {
          this.recordings[family] = buffers.filter((buffer): buffer is AudioBuffer => buffer !== null)
            .map(buffer => ({ buffer, onset: this.firstTransientOnset(buffer) }));
        }
      }));
  }

  /** Invoke from a genuine browser user interaction to permit Web Audio output. */
  unlock(): void {
    if (this.disposed || typeof window === "undefined") return;
    if (!this.ctx) {
      try {
        const ctx = acquireSharedAudioContext();
        if (!ctx) return;
        this.ctx = ctx;
        const compressor = this.ctx.createDynamicsCompressor();
        // Let the first 8 ms of the muzzle snap through before controlling
        // the louder blast/tail. Fast 1.5 ms compression erased the impact.
        compressor.threshold.value = -10;
        compressor.knee.value = 7;
        compressor.ratio.value = 2;
        compressor.attack.value = 0.012;
        compressor.release.value = 0.085;
        // Preserve the shot transient and tame concurrent-fire peaks.
        const peakGuard = createOutputPeakGuard(this.ctx);
        compressor.connect(peakGuard);
        peakGuard.connect(this.ctx.destination);
        this.output = this.ctx.createGain();
        this.output.gain.value = (this.volume / 100) * WEAPON_OUTPUT_SCALE;
        this.output.connect(compressor);
        this.feedbackOutput = this.ctx.createGain();
        this.feedbackOutput.gain.value = (this.feedbackVolume / 100) * WEAPON_OUTPUT_SCALE;
        this.feedbackOutput.connect(compressor);

        // Shared white-noise buffer is created once, not for every shot.
        const length = Math.ceil(this.ctx.sampleRate * 0.72);
        this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const samples = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        if (!this.recordingLoadStarted) {
          this.recordingLoadStarted = true;
          void this.loadRecordings(this.ctx);
        }
      } catch {
        this.ctx = null; // Audio not supported or blocked; gameplay must continue.
        this.output = null;
        this.feedbackOutput = null;
        this.noiseBuffer = null;
        return;
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  }

  play(category: WeaponSoundCategory, options: {
    weaponId?: string;
    suppressed?: boolean;
    /** ADS is accepted for regression coverage; it never changes shot acoustics. */
    aiming?: boolean;
    environment?: WeaponAcousticSpace;
    /** World distance to the sound source in game units; omit for local shots. */
    distance?: number;
    /** -1 left, +1 right (relative to camera direction). */
    pan?: number;
    /** Local per-event mix multiplier, typically 0.5..1. */
    volume?: number;
  } = {}): void {
    // Reserve several voices for the player when the arena is extremely busy.
    // Remote firefights must not exhaust voices reserved for the local gun.
    const voiceLimit = options.distance === undefined ? this.maxVoices + 8 : Math.max(4,this.maxVoices - 6);
    if (this.volume === 0 || this.disposed || this.activeVoices >= voiceLimit) return;
    this.unlock(); // Recover a suspended context on every real shot, including scoped ADS.
    const ctx = this.ctx;
    const out = this.output;
    if (!ctx || !out || !this.noiseBuffer) return;
    const isFlame = options.weaponId === "wonder_hellfire";
    if (isFlame) {
      // Continuous flamethrower sound: one overlapping wash every ~430ms,
      // never eight distinct gunshot transients per second.
      const at = ctx.currentTime;
      if (at - this.lastFlameHissAt < .43) return;
      this.lastFlameHissAt = at;
    }
    const profile = resolveWeaponSoundProfile(category, options.weaponId);
    if (!profile) return;

    if (ctx.state === "closed") return;
    const acoustics = resolveShotAcoustics(category, options);
    if (acoustics.level < .006) return;
    // Sound travels at ~343 m/s. A shot 40 m away reaches the player about
    // 120 ms after the muzzle flash, which is the single strongest cue for
    // distance in real gunfire. Capped so close contact fire stays immediate.
    const travelDelay = options.distance === undefined
      ? 0 : Math.min(.45, Math.max(0, options.distance) / 343);
    const now = ctx.currentTime + travelDelay;
    // Tiny per-shot variance prevents machine-like repetition without changing
    // the weapon's consistent class- and model-specific identity.
    const pitch = weaponPitch(options.weaponId ?? category) * (.983 + Math.random() * .034);
    const { level, suppressed } = acoustics;

    const spatialPan = options.pan === undefined ? null : ctx.createStereoPanner();
    if (spatialPan) {
      spatialPan.pan.value = Math.max(-1, Math.min(1, options.pan!));
      spatialPan.connect(out);
    }
    const tonalFilter = acoustics.cutoffHz === null ? null : ctx.createBiquadFilter();
    if (tonalFilter) {
      tonalFilter.type = "lowpass";
      tonalFilter.frequency.value = acoustics.cutoffHz!;
      tonalFilter.Q.value = .55;
      tonalFilter.connect(spatialPan ?? out);
    }
    const destination = tonalFilter ?? spatialPan ?? out;
    const bodyTime = profile.bodySeconds * (suppressed ? .72 : 1);
    const noiseTime = profile.noiseSeconds * (suppressed ? .55 : 1);
    this.activeVoices++;

    // A shot counts as ONE voice even though it uses several short layers.
    // Track every ended node so high-rate automatic fire cannot leak graphs.
    let remaining = 0;
    const track = (source: AudioScheduledSourceNode, nodes: AudioNode[]) => {
      remaining++;
      source.onended = () => {
        for (const node of nodes) node.disconnect();
        remaining--;
        if (remaining === 0) {
          this.activeVoices = Math.max(0, this.activeVoices - 1);
          tonalFilter?.disconnect();
          spatialPan?.disconnect();
        }
      };
    };
    const shape = (gain: GainNode, peak: number, attack: number, length: number, start = now) => {
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(.0001, peak), start + attack);
      gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    };

    // A sampled near-field report carries the complex real muzzle transient.
    // Lower the old synthetic transient/report rather than piling two blasts
    // together. Mechanism, weight, and spatial reflection remain distinct.
    const mix = resolveRecordedMix(category, options.weaponId);
    const family = mix.family;
    const takes = family && !suppressed && (options.distance === undefined || options.distance < 45)
      ? this.recordings[family] : undefined;
    const recorded = takes?.length ? takes[Math.floor(Math.random() * takes.length)] : null;
    const proceduralBlend = recorded ? mix.synthetic : 1;
    if (recorded) {
      const sample = ctx.createBufferSource();
      sample.buffer = recorded.buffer;
      // Crucial: do not follow fire rate with sample playback speed. LMGs at
      // 10–11 RPS must sound like discrete gunfire, not a fast-forwarded rifle.
      sample.playbackRate.value = mix.rate;
      const sampleGain = ctx.createGain();
      const clipSeconds = Math.min(mix.duration, Math.max(.008, recorded.buffer.duration - recorded.onset) / mix.rate);
      const sourceDuration = clipSeconds * mix.rate;
      const peak = level * mix.gain;
      sampleGain.gain.setValueAtTime(.0001, now);
      sampleGain.gain.linearRampToValueAtTime(Math.max(.0001, peak), now + .002);
      sampleGain.gain.exponentialRampToValueAtTime(.0001, now + clipSeconds);
      const sampleFilter = ctx.createBiquadFilter();
      sampleFilter.type = "lowpass";
      sampleFilter.frequency.value = Math.min(mix.cutoff, ctx.sampleRate * .43);
      sample.connect(sampleFilter).connect(sampleGain).connect(destination);
      track(sample, [sample, sampleFilter, sampleGain]);
      // The full 7.62 mm asset can contain multiple discharges. Only use the
      // first ~90–105 ms, then let the dedicated DMR/sniper tails ring out.
      sample.start(now, recorded.onset, sourceDuration);
    }

    // Caliber body: audible mid/low sweep rather than just a sine-like bass tone.
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = profile.bodyType;
    body.frequency.setValueAtTime(profile.bodyHz * pitch, now);
    body.frequency.exponentialRampToValueAtTime(Math.max(22, profile.bodyEndHz * pitch), now + bodyTime);
    shape(bodyGain, profile.bodyLevel * level * .80 * (recorded ? mix.body : 1), .0015, bodyTime);
    body.connect(bodyGain).connect(destination);
    track(body, [body, bodyGain]);
    body.start(now);
    body.stop(now + bodyTime + .008);

    // Textured midrange report, separate from the initial muzzle transient.
    const burst = ctx.createBufferSource();
    burst.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = profile.filter;
    filter.Q.value = profile.noiseQ;
    filter.frequency.setValueAtTime(profile.noiseHz * pitch, now);
    if (category === "melee") filter.frequency.exponentialRampToValueAtTime(440 * pitch, now + noiseTime);
    else if (category === "sniper") filter.frequency.exponentialRampToValueAtTime(650 * pitch, now + noiseTime);
    const burstGain = ctx.createGain();
    shape(burstGain, profile.noiseLevel * level * .75 * proceduralBlend,
      isFlame ? .09 : category === "melee" ? .037 : .0013, noiseTime);
    burst.connect(filter).connect(burstGain).connect(destination);
    track(burst, [burst, filter, burstGain]);
    burst.start(now, Math.random() * .09);
    burst.stop(now + noiseTime + .008);

    // Open shotgun report: a short, wide-spectrum pressure burst. It is NOT
    // routed through the legacy lowpass noise filter; the Mauler's main noise
    // already sounds like a sharp bang rather than a suppressed "whump".
    if (!isFlame && acoustics.blastLevel > .01) {
      const blast = ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const blastHigh = ctx.createBiquadFilter();
      blastHigh.type = "highpass";
      blastHigh.frequency.value = acoustics.blastHighpassHz * pitch;
      blastHigh.Q.value = .55;
      const blastLow = ctx.createBiquadFilter();
      blastLow.type = "lowpass";
      blastLow.frequency.value = Math.min(acoustics.blastLowpassHz, ctx.sampleRate * .43);
      blastLow.Q.value = .55;
      const blastGain = ctx.createGain();
      shape(blastGain, acoustics.blastLevel * .72 * proceduralBlend, .00035, acoustics.blastSeconds);
      blast.connect(blastHigh).connect(blastLow).connect(blastGain).connect(destination);
      track(blast, [blast, blastHigh, blastLow, blastGain]);
      blast.start(now, Math.random() * .11);
      blast.stop(now + acoustics.blastSeconds + .006);
    }

    // Suppressed shot: the muzzle blast is gone, so what is left is the gas
    // signature venting through the baffles ("thump") plus the action working.
    if (!isFlame && acoustics.gasLevel > .01) {
      const gas = ctx.createBufferSource();
      gas.buffer = this.noiseBuffer;
      const gasFilter = ctx.createBiquadFilter();
      gasFilter.type = "bandpass";
      gasFilter.frequency.value = acoustics.gasHz * pitch;
      gasFilter.Q.value = 1.1;
      const gasGain = ctx.createGain();
      shape(gasGain, acoustics.gasLevel * .5, .004, acoustics.gasSeconds);
      gas.connect(gasFilter).connect(gasGain).connect(destination);
      track(gas, [gas, gasFilter, gasGain]);
      gas.start(now, Math.random() * .12);
      gas.stop(now + acoustics.gasSeconds + .008);
    }

    // Supersonic ballistic crack for high-velocity rifles/magnums when unsuppressed.
    const isSupersonic = !suppressed && !isFlame && (
      category === "assault" || category === "dmr" || category === "sniper" ||
      category === "lmg" || options.weaponId === "pistol_magnum"
    );
    if (isSupersonic) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = "highpass";
      crackFilter.frequency.value = 3400 * pitch;
      crackFilter.Q.value = 0.7;
      const crackGain = ctx.createGain();
      shape(crackGain, level * 0.3, 0.0004, 0.011);
      crack.connect(crackFilter).connect(crackGain).connect(destination);
      track(crack, [crack, crackFilter, crackGain]);
      crack.start(now, Math.random() * 0.05);
      crack.stop(now + 0.014);
    }

    // Mechanical bolt/receiver clack for conventional firearms.
    const isFirearm = category !== "melee" && category !== "launcher" && !options.weaponId?.startsWith("wonder_");
    if (isFirearm) {
      const mechDelay = 0.018 + Math.random() * 0.008;
      const mech = ctx.createBufferSource();
      mech.buffer = this.noiseBuffer;
      const mechFilter = ctx.createBiquadFilter();
      mechFilter.type = "bandpass";
      mechFilter.frequency.value = 2500 * pitch;
      mechFilter.Q.value = 3.2;
      const mechGain = ctx.createGain();
      mechGain.gain.setValueAtTime(0.0001, now + mechDelay);
      mechGain.gain.exponentialRampToValueAtTime(Math.max(0.001, level * 0.16), now + mechDelay + 0.002);
      mechGain.gain.exponentialRampToValueAtTime(0.0001, now + mechDelay + 0.016);
      mech.connect(mechFilter).connect(mechGain).connect(destination);
      track(mech, [mech, mechFilter, mechGain]);
      mech.start(now + mechDelay, Math.random() * 0.04);
      mech.stop(now + mechDelay + 0.018);
    }

    // Brass shell casing clink for local player's cased firearms.
    if (isFirearm && options.distance === undefined && category !== "shotgun") {
      const clinkDelay = 0.21 + Math.random() * 0.14;
      const clinkOsc = ctx.createOscillator();
      clinkOsc.type = "sine";
      clinkOsc.frequency.value = 3900 + Math.random() * 1400;
      const clinkGain = ctx.createGain();
      clinkGain.gain.setValueAtTime(0.0001, now + clinkDelay);
      clinkGain.gain.exponentialRampToValueAtTime(Math.max(0.001, level * 0.045), now + clinkDelay + 0.003);
      clinkGain.gain.exponentialRampToValueAtTime(0.0001, now + clinkDelay + 0.048);
      clinkOsc.connect(clinkGain).connect(destination);
      track(clinkOsc, [clinkOsc, clinkGain]);
      clinkOsc.start(now + clinkDelay);
      clinkOsc.stop(now + clinkDelay + 0.052);
    }

    // Dry muzzle crack: broadband 1.2–9k transient lasting only 10–40ms.
    // This is intentionally absent from a genuinely suppressed shot.
    if (!isFlame && acoustics.crackLevel > .02) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const crackHigh = ctx.createBiquadFilter();
      crackHigh.type = "highpass";
      crackHigh.frequency.value = acoustics.crackHz * pitch;
      const crackLow = ctx.createBiquadFilter();
      crackLow.type = "lowpass";
      crackLow.frequency.value = Math.min(12000, ctx.sampleRate * .43);
      const crackGain = ctx.createGain();
      shape(crackGain, acoustics.crackLevel * .85 * proceduralBlend, .0007, acoustics.crackSeconds);
      crack.connect(crackHigh).connect(crackLow).connect(crackGain).connect(destination);
      track(crack, [crack, crackHigh, crackLow, crackGain]);
      crack.start(now, Math.random() * .07);
      crack.stop(now + acoustics.crackSeconds + .006);
    }

    // Pressure pulse: fast, pitched-down low-frequency impact instead of
    // prolonged muffled rumble. Heavy guns get a lower, longer thump.
    if (!isFlame && acoustics.punchLevel > .01) {
      const punch = ctx.createOscillator();
      punch.type = "sine";
      const punchGain = ctx.createGain();
      punch.frequency.setValueAtTime(acoustics.punchHz * pitch * 1.30, now);
      punch.frequency.exponentialRampToValueAtTime(acoustics.punchHz * pitch * .72, now + acoustics.punchSeconds);
      shape(punchGain, acoustics.punchLevel * .72 * (recorded ? mix.body : 1), .002, acoustics.punchSeconds);
      punch.connect(punchGain).connect(destination);
      const bodyPunch=ctx.createOscillator(), bodyPunchGain=ctx.createGain();
      bodyPunch.type="triangle";
      bodyPunch.frequency.setValueAtTime(acoustics.punchHz*pitch*2.4,now);
      bodyPunch.frequency.exponentialRampToValueAtTime(acoustics.punchHz*pitch*1.4,now+acoustics.punchSeconds);
      shape(bodyPunchGain,acoustics.punchLevel*.26*(recorded ? mix.body : 1),.001,acoustics.punchSeconds*.8);
      bodyPunch.connect(bodyPunchGain).connect(destination);
      track(bodyPunch,[bodyPunch,bodyPunchGain]);
      bodyPunch.start(now);bodyPunch.stop(now+acoustics.punchSeconds+.008);
      track(punch, [punch, punchGain]);
      punch.start(now);
      punch.stop(now + acoustics.punchSeconds + .008);
    }

    // The old filtered-noise body had almost no 300 Hz–8 kHz energy after the
    // muzzle tick, creating the perception of a muted gun. Give conventional
    // shots a separate short, full-bodied pressure report. No added boom to
    // electronic / bow / flame Wonder Weapons.
    if (acoustics.reportLevel > .01) {
      const report = ctx.createBufferSource();
      report.buffer = this.noiseBuffer;
      const reportHigh = ctx.createBiquadFilter();
      reportHigh.type = "highpass";
      reportHigh.frequency.value = (category === "shotgun" || category === "sniper" ? 220 : 360) * pitch;
      const reportGain = ctx.createGain();
      shape(reportGain, acoustics.reportLevel * .47 * proceduralBlend, .0006, acoustics.reportSeconds);
      report.connect(reportHigh).connect(reportGain).connect(destination);
      track(report, [report, reportHigh, reportGain]);
      report.start(now, Math.random() * .14);
      report.stop(now + acoustics.reportSeconds + .006);
    }

    // Receiver / bolt / pump action: metallic short clack just AFTER the shot.
    // Suppressors remove the muzzle report, but don't silence the mechanism.
    if (acoustics.mechanicalLevel > .01) {
      const action = ctx.createBufferSource();
      action.buffer = this.noiseBuffer;
      const actionFilter = ctx.createBiquadFilter();
      actionFilter.type = "bandpass";
      actionFilter.frequency.value = acoustics.mechanicalHz * pitch;
      actionFilter.Q.value = 2.4;
      const actionGain = ctx.createGain();
      const actionStart = now + acoustics.mechanicalDelay;
      shape(actionGain, acoustics.mechanicalLevel * .40, .001, .034, actionStart);
      action.connect(actionFilter).connect(actionGain).connect(destination);
      track(action, [action, actionFilter, actionGain]);
      action.start(actionStart, Math.random() * .16);
      action.stop(actionStart + .041);
    }

    // Location gives a gun report a sense of scale. A low-level, delayed and
    // filtered reflection (not another dry shot) makes exteriors feel open and
    // an enclosed bunker punch back quickly. Cap tails under automatic fire
    // and on dense multiplayer servers; never let reflections mask footsteps.
    const localShot = options.distance === undefined;
    const lastTail = localShot ? this.lastLocalTailAt : this.lastRemoteTailAt;
    const reflectionsAudible = acoustics.reflections.length > 0 &&
      (localShot || (options.distance! < 50 && this.activeVoices < 24)) &&
      now - lastTail > (localShot ? .14 : .23);
    if (reflectionsAudible) {
      if (localShot) this.lastLocalTailAt = now;
      else this.lastRemoteTailAt = now;
      for (const tap of acoustics.reflections) {
        if (tap.level <= .004) continue;
        const echo = ctx.createBufferSource();
        echo.buffer = this.noiseBuffer;
        const echoFilter = ctx.createBiquadFilter();
        echoFilter.type = "bandpass";
        echoFilter.frequency.value = tap.hz * pitch;
        echoFilter.Q.value = .58;
        const echoGain = ctx.createGain();
        const echoStart = now + tap.delay;
        shape(echoGain, tap.level * .36, .014, tap.seconds, echoStart);
        echo.connect(echoFilter).connect(echoGain).connect(destination);
        track(echo, [echo, echoFilter, echoGain]);
        echo.start(echoStart, Math.random() * .09);
        echo.stop(echoStart + tap.seconds + .008);
      }
    }
  }

  /** Distinct two-note elimination chime. Invoked only for a confirmed local kill. */
  playElimination(headshot = false): void {
    if (this.disposed || this.feedbackVolume <= 0) return;
    this.unlock(); // Combat chimes work even when gunfire is muted.
    const ctx = this.ctx;
    if (!ctx || !this.feedbackOutput || ctx.state === "closed") return;
    const t = ctx.currentTime;
    const notes = headshot ? [880, 1318] : [660, 990];
    notes.forEach((hz, index) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, t + index * 0.085);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, t + index * 0.085);
      amp.gain.exponentialRampToValueAtTime(0.23, t + index * 0.085 + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + index * 0.085 + 0.17);
      osc.connect(amp).connect(this.feedbackOutput!);
      osc.start(t + index * 0.085);
      osc.stop(t + index * 0.085 + 0.18);
      osc.onended = () => { osc.disconnect(); amp.disconnect(); };
    });
  }

  dispose(): void {
    this.disposed = true;
    const ctx = this.ctx;
    try { this.output?.disconnect(); } catch {}
    try { this.feedbackOutput?.disconnect(); } catch {}
    this.ctx = null;
    this.output = null;
    this.feedbackOutput = null;
    this.noiseBuffer = null;
    this.recordings = {};
    releaseSharedAudioContext(ctx);
  }
}
