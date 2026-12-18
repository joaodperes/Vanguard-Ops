/** Persistent tactical consumable slot. The authoritative selection lives in
 * the player's Loadout row; clients send only use intent to the match server.
 * Stock refills on respawn, not on weapon swaps.
 */
/** The Frag Grenade's blast is the reference "area" every thrown charge uses.
 * Impact charges (Explosive Payload, Drillcharge) reuse it so a burst reads as
 * one consistent piece of the world rather than a per-item private radius. */
export const FRAG_BLAST_RADIUS = 12;
export const EQUIPMENT = [
  { id: "frag", unlockLevel: 1, name: "Frag Grenade", type: "blast", charges: 2, cooldownMs: 900, radius: FRAG_BLAST_RADIUS, damage: 140, description: "Large-area blast with strong center damage, falloff and cover protection." },
  { id: "flashbang", unlockLevel: 5, name: "Flashbang", type: "flash", charges: 2, cooldownMs: 1000, radius: 14, damage: 0, description: "Wide-area whiteout and reduced hearing for up to 3.6 seconds. All movement and weapon controls remain available." },
  { id: "smoke", unlockLevel: 7, name: "Smoke Grenade", type: "smoke", charges: 2, cooldownMs: 1000, radius: 7.5, damage: 0, description: "Deploys a dense 7.5m smoke cloud for 10 seconds that breaks sightlines and bot targeting across objectives." },
  { id: "mine", unlockLevel: 10, name: "Proximity Mine", type: "mine", charges: 2, cooldownMs: 1000, radius: 2.4, damage: 140, description: "One-hit takedown for the enemy that triggers it; nearby enemies take splash damage. Persists until the owner dies or leaves. Gunfire can detonate it; kills credit its owner." },
  { id: "stim", unlockLevel: 12, name: "Field Stim", type: "stim", charges: 2, cooldownMs: 2500, radius: 0, damage: 0, description: "Instant self-injector restoring 40 HP, clearing active flash, taser and poison debuffs, and boosting movement speed by 18% for 4.5 seconds." },
  { id: "knives", unlockLevel: 15, name: "Throwing Knives", type: "knife", charges: 1, cooldownMs: 430, radius: 16, damage: 140, description: "One-hit takedown on ordinary operators. Precision throw; bosses resist." },
  { id: "cover", unlockLevel: 18, name: "Cover Shield", type: "cover", charges: 1, cooldownMs: 1200, radius: 0, damage: 0, description: "Deploy a fixed 160 HP barricade with a centered ADS firing slit. One active at a time, 40-second lifetime." },
  { id: "taser", unlockLevel: 20, name: "Taser", type: "taser", charges: 3, cooldownMs: 1300, radius: 17, damage: 25, description: "Shocks for 25 damage, disables ADS for 2.4 seconds and reveals electrical arcs. Movement and hip-fire remain available." },
  { id: "poison_dart", unlockLevel: 25, name: "Poison Dart", type: "poison", charges: 3, cooldownMs: 620, radius: 24, damage: 18, description: "Aimed dart that inflicts additional poison damage over time." },
] as const;
export const SMOKE_GRENADE_DURATION_MS = 10_000;
export const STIM_HEAL_AMOUNT = 40;
export const STIM_BOOST_MS = 4500;
export const STIM_SPEED_MULTIPLIER = 1.18;
export type EquipmentId = (typeof EQUIPMENT)[number]["id"];
export type EquipmentDef = (typeof EQUIPMENT)[number];
/** Tactical gear is level-earned; no credit purchase or per-item inventory needed. */
export function equipmentUnlocked(id: string | null | undefined, level: number): boolean {
  const item = EQUIPMENT.find(e => e.id === id);
  return !!item && level >= item.unlockLevel;
}
export function equipmentAvailable(id: string | null | undefined, level: number): EquipmentId {
  return equipmentUnlocked(id, level) ? id as EquipmentId : DEFAULT_EQUIPMENT;
}
export const EQUIPMENT_STORAGE_KEY = "vanguard_equipment";
export const DEFAULT_EQUIPMENT: EquipmentId = "frag";
/** Tactical stock carried over when a queued kit changes the tactical item.
 *
 *  Stock refills on respawn, never on a swap, and the rule must be identical on
 *  both sides of the wire: the client used to reset the counter to the new
 *  item's charges while the server kept the old count, so the HUD promised a
 *  grenade the server had already spent. One press then cost the predicted
 *  charge and the authoritative one at once — both charges gone, nothing thrown.
 *  A swap keeps what is left, capped by the new item's capacity. */
export function tacticalSupplyAfterKitChange(nextId: string | null | undefined, currentCharges: number): number {
  const cap = equipmentById(nextId).charges;
  return Math.max(0, Math.min(cap, Math.floor(currentCharges)));
}

export function equipmentById(id: string | null | undefined): EquipmentDef {
  return EQUIPMENT.find(e => e.id === id) ?? EQUIPMENT[0];
}
export function equipmentSelection(): EquipmentId {
  if (typeof window === "undefined") return DEFAULT_EQUIPMENT;
  try { return equipmentById(localStorage.getItem(EQUIPMENT_STORAGE_KEY)).id; }
  catch { return DEFAULT_EQUIPMENT; }
}
