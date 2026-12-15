# Round 29 — Phase Tracker (Mauler CS focus-fire magazine)

## What it is

A Mauler CS-only **magazine** attachment. While the optic is up it draws one ray
per pellet, and holding the sights spools a tracker that pulls the whole
pattern onto the centre of mass of the body under the reticle. Full charge lands
all eight pellets on one point — 8 × 15 = 120 damage — which is a one-shot
inside the shotgun's effective range, paid for with 1.2 s of holding still in
plain view.

| | |
| --- | --- |
| id | `mag_phase_tracker` |
| slot | magazine |
| weapon | `shotgun_combat` (Mauler CS) only |
| unlock | level 22 · 780 credits |
| stat effects | **none** — the attachment changes geometry, not numbers |
| focus time | `PHASE_TRACKER_FOCUS_MS = 1200` |

## How the pull-in works

`src/lib/phase-tracker.ts` is the single source of truth, shared by the client
engine and the authoritative server:

1. **Charge.** `phaseTrackerFocus(aiming, adsStartedAt, now)` → 0..1 over 1.2 s of
   sight time. Linear, so the HUD meter reads as the literal timer.
2. **Pattern.** `phaseTrackerSpreadDirections(...)` replaces the random cone with
   a deterministic golden-angle spiral inside the same cone. Pellet 0 still rides
   the reticle. This is what makes the projected rays honest: random pellets
   could not be predicted, so while the tracker is fitted the pellets are not
   random.
3. **Target.** `phaseTrackerTarget(...)` picks the nearest body the reticle ray
   actually meets and returns its centre of mass (`0.55 × body height`, upper
   chest — headshots stay a skill, not a gift). Both call sites additionally
   require line of sight, so it is not a magnet through walls.
4. **Pull-in.** `phaseTrackerConverge(...)` re-aims each pellet at the target's
   own distance, so the cone closes instead of collapsing in front of the muzzle.
   Blend weight is `smoothstep(focus)`: the first half charges the meter while
   the pattern is still wide, the last few tenths do the closing.

## Where it is wired

- **Authoritative server** (`game-server.ts`): the shotgun pellet loop builds one
  `phaseTrackerPellets(...)` solution per volley and every pellet fires from it.
  The charge is derived from `room.adsStartedAt` — the server's own clock, so no
  client claim is trusted and latency cannot shift the geometry between the
  prediction and the shot. `phaseTrackerServerTarget(...)` applies the same
  hostility, spawn-protection and line-of-sight gates the splash code uses.
- **Offline engine** (`fps-engine.ts`): the local pellet loop consumes
  `phaseTrackerSolution(...)`, the same function the ray overlay draws from.
- **Ray overlay**: one fixed-capacity `LineSegments` (16 pellets, no per-frame
  allocation), rebuilt at 14 Hz while the sights are up. Each ray stops where
  that pellet would stop — cover boxes and combatant capsules included — so a
  ray ending on a wall is telling the truth. Colour runs cold blue while the
  pattern is wide and snaps green once the charge is full and a body is tracked.
  Torn down on dispose, on sights-down, and on Survival pause.
- **HUD**: a compact `PHASE ▮▮▮▯▯ 68%` meter beside the ammo, reading `LOCK`
  at full charge with a body under the reticle.
- **Challenge flavour**: `mag_phase_tracker → ads_kills`, matching the playstyle.

## Decisions and their reasons

- **Charge is sight time, not lock time.** A lock timer would have to be tracked
  per player per tick from view angles to stay authoritative, and could still be
  gamed by sweeping the reticle across targets. Sight time is already on the
  server (`adsStartedAt`), cannot be spoofed, and produces the same experience:
  aim at a body, watch the meter fill, fire. If the feel needs the stricter
  version later, `PHASE_TRACKER_FOCUS_MS` and the focus function are the seam.
- **Hipfire keeps the printed pattern but never focuses.** Firing from the hip
  with the tracker fitted is *more predictable* than a random cone, which is a
  fair trade for spending a magazine slot.
- **No stat effects.** The one-shot comes from convergence, not from a damage
  buff, so the Mauler keeps its exact TTK profile in every other configuration
  and the weapon-TTK audit is untouched.
- **Bots never converge.** Bots do not hold sights, and the server has no
  `adsStartedAt` for them, so their focus is 0: if a bot ever carries the
  tracker (a Gun Game tier roll can hand one out) it fires the deterministic
  pattern with no pull-in. Their offline pellet path still uses the ordinary
  cone, which only affects a solo match.
- **Gun Game may roll it.** The Mauler tier can arrive with the tracker fitted;
  it is a real attachment, not an excluded one, and the mode exists to exercise
  attachments.

## Tests

`tests/phase-tracker.test.ts` (24 tests):

- catalog: magazine slot, Mauler-only, `effects: {}`, reachable through
  `compatibleAttachments`, **not** reachable on other shotguns, old magazines
  intact;
- charge: exact 1.2 s curve, no charge with sights down or a non-finite clock;
- convergence curve: eased, monotonic, 0 → 0 and 1 → 1, early charge leans
  towards the meter;
- pattern: pellet 0 on the reticle, everything inside the cone, deterministic,
  no two pellets on the same spoke;
- pull-in: full charge lands every pellet on the same point within 1e-6,
  monotonic tightening, LOS gate pinned in both paths;
- target: nearest body, centre of mass above the feet, dead and out-of-range
  bodies ignored;
- shots: null without the tracker, hipfire unchanged, charged ADS converges;
- **lethality pin**: `pellets × damage ≥ 100`, so a future damage pass that
  quietly retires the one-shot trips a test with the reason attached;
- wiring pins for both firing paths, the server ADS clock, the throttled ray
  buffer, its teardown, and the HUD meter.

Full suite: 379 pass across 44 files. `content:validate` clean. `tsc` and
`eslint` clean.

## Tuning knobs

- `PHASE_TRACKER_FOCUS_MS` — currently 1200 ms, per the brief.
- `PHASE_TRACKER_AIM_FRACTION` — 0.55 of body height; lower it to pull pellets
  toward the gut, raise it to reward chest/head placement.
- `phaseTrackerConvergence` — swap smoothstep for linear for a more forgiving
  early lock, or for a cubic for a snappier finish.
- `PHASE_TRACKER_RAY_CAPACITY` / the 70 ms rebuild tick — visual density vs cost.
