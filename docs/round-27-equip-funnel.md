# Round 27 — One equip funnel: why Gun Game kept breaking

## The question

After round 26 fixed four sight/launcher reports, the obvious follow-up was: *why
have these sorts of issues been specific to Gun Game?* The crossbow and the
launcher failed the same way, in the same mode, and the mode existed to swap
weapons automatically.

## The answer

Every mode equips a weapon through a **slot**: `swapWeapon()` or
`equipQueuedLoadout()` set the weapon, its stats, its sight, its magazine, cancel
the reload/burst/akimbo state and ask for a viewmodel rebuild. Gun Game has no
slot. `swapWeapon()` returns early (`fps-engine.ts`), `currentSlot` keeps pointing
at whatever the loadout left, and the tier weapon was written inline in **five**
places that each copied a different subset of "equipped":

| site | what it set |
| --- | --- |
| constructor | `weaponId` (and stats from an *empty* attachment map, then the kit a few lines later) |
| `matchStarted` sync | `weaponId`, `eff`, `sightDef`, ammo |
| `gungameProgress` | same, plus knives |
| `advanceLocalGungameTier` | same |
| `equipQueuedLoadout` | `weaponId = primaryWeaponId` — unguarded, so a loadout packet could hand the player their own rifle while the HUD announced a tier |

Three mechanisms turned that into "the gun is in my hands but does nothing":

1. **Per-weapon runtime state was never reset on a tier change.**
   `specialFireMode` (the MGL/smoke alt-fire toggle) is a single flag that
   `fireOneShot` branches on *before* the projectile path. Only `swapWeapon()`
   and respawn cleared it. A launcher tier could therefore arrive with the
   previous weapon's flag still set and skip the rocket entirely. The crossbow's
   bolt chamber, burst timers and reload flags had the same shape of hole.
2. **48 raw `this.weaponId === "…"` comparisons** with a private flag each: any
   path that changed the weapon without running that weapon's setup was a silent
   no-op, and nothing checked that a new weapon was registered in all of them.
3. **Two sources of truth online.** The server advanced the tier and scored the
   shot against *its* `attacker.weaponId`; the client mirrored `gungameProgress`
   and fired from *its* `weaponId`. Any disagreement looked like "hit, no damage".

## What changed

### A. One equip funnel (`FPSEngine.equipWeapon`)

```ts
private equipWeapon(next: EquippedWeapon): void {
  const previousId = this.equipped.id;
  this.equipped = next;
  this.ammoInMag = next.ammoInMag;
  this.resetWeaponRuntime(previousId, next.id);
  if (weaponById(next.id).category === "melee") { this.aiming = false; this.adsProgress = 0; }
}
```

Every equip path now calls it: slot swap (all four slots), queued loadout, Gun
Game tier (one `equipGungameTier()` used by the constructor, match start, the
server packet and the offline advance), weapon pickup, survival downed/recovered,
self-revive and the Orbital Reaper melee override. Callers keep their own extras
(ammo booking, swap SFX, ready gate, server packet) — the *invariants* live in one
place.

`resetWeaponRuntime` clears exactly `WEAPON_RUNTIME_RESET_FIELDS`
(`src/lib/equipped-weapon.ts`): `specialFireMode`, the four burst fields,
`reloading`/`reloadEndsAt`/`reloadStartedAt`, `boltActionUntil`, `railChargeAt`,
`railShotLocked`. It also empties the crossbow chamber when the crossbow is
*entering* the hands and refills the throwing-knife pouch when that is what is
equipping.

### B. The equipped weapon is a value, not four fields

`src/lib/equipped-weapon.ts` owns `EquippedWeapon`
(`id`, `eff`, `sight`, `ammoInMag`, `slot`, `attachments`) and the only
construction site (`equippedWeapon()`). In the engine the old fields became
read-only projections:

```ts
private equipped: EquippedWeapon = equippedWeapon({ id: "rifle_ar", ammoInMag: 0 });
private get weaponId(): string { return this.equipped.id; }
private get eff(): EffectiveStats { return this.equipped.eff; }
private get sightDef(): SightDef { return this.equipped.sight; }
```

A write outside the funnel is now a **compile error**, which is how the 13 stray
assignments were found. `getCurrentAttachments()` lost its Gun Game branch: the
attachment map the stats were resolved from travels with the weapon.

Two real bugs fell out of this: the first Gun Game tier was built from an empty
attachment map (its kit only applied later), and a loadout packet could replace
the tier weapon mid-match.

### C. Capabilities instead of weapon-id strings

`src/lib/weapon-behaviour.ts` answers what the trigger actually asks:

* `weaponShotKind()` — `hitscan | projectile | beam | deployable | melee | thrown`,
  derived from the catalog (`explosive`, `wonder.kind`, category, throwing knives);
* `firesProjectileRound()` — the rocket branch;
* `ALTERNATE_FIRE_ATTACHMENTS` / `alternateFireAttachment()` / `hasAlternateFire()`
  — one list, used by the toggle, the HUD action list and the fire path;
* `usesBoltCharges()` — the crossbow chamber, now used by all seven crossbow sites;
* `weaponBehaviour()` — per-weapon runtime state, i.e. what an equip must re-seed.

The fire path no longer trusts the flag alone:

```ts
if (this.specialFireMode && hasAlternateFire(this.getCurrentAttachments())) { … }
```

Raw `this.weaponId ===` comparisons: **49 → 42**. `tests/weapon-behaviour.test.ts`
ratchets the number and fails if it grows.

### D. One authority for progression

Online, `advanceLocalGungameTier()` no longer moves the tier at all — the server
owns it and `gungameProgress` is the only thing that moves the player. The packet
handler now routes through `equipGungameTier()` and logs a warning if the tier id
it resolves locally disagrees with the server's, or if the equipped weapon is not
what the server said after the equip. A desync now shows up in the console
instead of as "no damage".

## Rules worth keeping

* A new weapon mechanic gets a capability in `weapon-behaviour.ts`, never a new
  `this.weaponId === "…"` in the engine.
* A new per-weapon runtime field goes in `WEAPON_RUNTIME_RESET_FIELDS` *and* in
  `resetWeaponRuntime` — the test fails if only one of them is done.
* Nothing assigns `this.weaponId` / `this.eff` / `this.sightDef`: they are getters.
* Equipping is `equipWeapon(equippedWeapon({ … }))`. If you are about to write
  `this.weaponId = …` in a new code path, that path belongs in the funnel.

## Tests

| file | pins |
| --- | --- |
| `tests/equip-funnel.test.ts` | the value is written in exactly two places; the triple is read-only; every reset field is cleared; every equip path calls the funnel; a loadout cannot replace a tier; online never advances the tier locally |
| `tests/weapon-behaviour.test.ts` | shot kinds per family; `firesProjectileRound` matches the catalog for all weapons; alt fire is one list; crossbow chamber state; the string-check ratchet |
| `tests/gungame-launcher-projectile.test.ts` | one rocket per shot; launcher damage reachability (round 26) |
