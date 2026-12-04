# Round 26 — The sight picture: irons under the reticle, launcher rails below the optic

Four reports, one subject: what the weapon body does to the middle of the screen
while aiming.

1. iron sights put the crosshair *inside* the sight instead of above it, and the
   whole weapon was too big on screen;
2. the sledgehammer's support arm read as growing out of the player's chest;
3. the RL-7 dealt no damage in Gun Game;
4. the RL-7 / Breach-2 / Swarm-3 scopes sat on a rail that left no gap to aim
   through.

## 1. Irons aim *below* the crosshair — `src/lib/viewmodel-iron-sight.ts`

The ADS pose used to align `mount + IRON_SIGHT_LIFT` (the top of the rear notch)
with the reticle. That is exactly the height the front blade occupies, so the
reticle was always drawn *inside* the sight, on top of the steel the player was
trying to use. Making the blade smaller alone could not fix it: the blade was
already 12 × 38 mm and the Wasp PDW holds it ~25 cm from the eye, where it covers
5 × 30 px — taller than the crosshair.

The fix is a shared, screen-space aim line instead of a mount offset. Every iron
sight now derives the alignment from its **blade tip**:

```
aim = tip + IRON_SIGHT_RETICLE_CLEARANCE * depth * tan(fov/2) / vmScale
```

so the tip projects a fixed `IRON_SIGHT_RETICLE_CLEARANCE` (0.035 NDC ≈ 13 px at
720p) *below* the centre. Because the whole rigid model moves, the notch, the
ears and the receiver drop by the same amount — the picture reads as "sights
below the crosshair", which is what a first-person iron sight looks like when it
is not blocking the target.

| | before | after |
| --- | --- | --- |
| alignment | `sightMountY + riser + 0.013·vmScale` | `ironAimLineLocal()` (tip + gap) |
| blade | 12 × 38 × 23 mm | 9 × 30 × 20 mm (`IRON_POST_*`) |
| ears / bridge | authored per weapon, 3 sites | one set of constants (`IRON_EAR_*`, `IRON_BRIDGE_*`) |
| blade tip on screen | on the reticle | **−12.6 px, every weapon** |
| ear tops | up to +2.7 px (inside the crosshair) | −3.4 px (Wasp) … −16.3 px (Bastion) |

The blade tip is the same screen height on the Wasp (25 cm from the eye) and the
RL-7 (80 cm) because the depth is part of the rule, not a per-weapon number.

Mounted optics are deliberately untouched: a red dot's reticle *is* the centre of
its window, so the window stays centred. Magnified optics hide the viewmodel.

## 4. A launcher's rail is a platform, not a fence

`weapon-models.ts` authored the launchers' top rail at `y = .16`, i.e. **3 cm
above their own sight mount plane** (`.1284` on the Breach-2). The optic was
mounted *inside* its rail, and the rail — 0.5 m from the eye — covered the upper
half of the window: a slot too short to read a crosshair in.

The rail now sits on the tube's crown and just under the optic mount
(`h·.47 + .025 − .006`), and a mounted optic on any firearm also has to leave a
screen-space band around the reticle (`OPTIC_RETICLE_WINDOW_NDC = 0.045`, ≈16 px).
That band is what the weapon-unit 2 cm rule could not express: a 3 cm rail half a
metre away is 3 cm of body but 20 px of screen.

| launcher | rail before | rail after | red-dot riser | gap under the reticle |
| --- | --- | --- | --- | --- |
| RL-7 | `.16` (above the mount) | under the mount | 0.0198 | ≥ 16 px |
| Breach-2 | `.16` | under the mount | 0.0270 | ≥ 16 px |
| Swarm-3 | `.16` | under the mount | 0.0458 | ≥ 16 px |

The same band also fixed the Reclaimer's bow prod and the heavy sniper's barrel
(they were inside the crosshair by 5–7 px); the ceiling in the test is 6 cm.

The iron fix additionally retired three allowlisted "this body is meant to be in
the way" exceptions: the RL-7, the Bastion and the Hellfire now pass the ordinary
body-clearance rule.

## 2. Sledgehammer hold — `src/lib/melee-styles.ts`

The slam hold had `roll: −.07`, which tipped the head to the player's **right**:
the support hand had to come back across the shoulders, so from the camera the
left glove read as a stub growing out of the chest. The haft now leans out over
the empty left side (`roll: .13`, `yaw: .09`) and the head and leading fist sit
in front of the body where a two-handed carry reads.

## 3. Gun Game launcher damage

The launcher tier's rocket was drawn **twice** per shot: once optimistically when
the trigger was pulled (both modes — that is the visual the player judges the shot
by) and again from the server echo of the same shot. Two warheads left the tube,
one explosion landed, and when the echo's ray landed short the player saw a hit
that nothing scored. The self echo is now a no-op for explosives, so one shot
draws exactly one rocket.

Verified along the way and pinned by `tests/gungame-launcher-projectile.test.ts`:
the Gun Game kit list is never empty, `blastCanDamage()` has no team line in
`gungame` (the tier is free-for-all), every launcher's direct damage ≥ 40 with
contact splash ≥ half the warhead, and offline the local projectile still carries
`w.stats.damage` with `applyLocalSplash` set.

## Rules worth keeping

* One screen height per sight, derived from the geometry: `ironAimLineLocal()`
  for irons, `sightMountHeight + riser` for optics.
* `sightRiserHeight()` stays **0 for irons on every weapon** — the iron fix lives
  in the aim line, never in a riser. Pinned by test.
* Anything the ADS picture must clear is measured against the eye, in NDC, not in
  weapon units.
* Tests: `tests/iron-sight-aim-line.test.ts`, `tests/weapon-sight-clearance.test.ts`,
  `tests/gungame-launcher-projectile.test.ts`, `tests/melee-weapon-shapes.test.ts`.
