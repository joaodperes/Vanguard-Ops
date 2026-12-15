# Maps — layouts, routes and map-specific mechanics

This document is the maintained reference for shipped map layouts and their notable
mechanics. The canonical runtime content remains in `src/data/maps/` and the shared
map, objective and event logic in `src/lib/`. Treat this document as an explanatory
guide, not a replacement for those sources.

## Visual material pass — Whiteout Depot, Floodgate and Orbital Nexus

Whiteout's walls now use a frosted enamel/ice-panel procedural tile with blue
bulkhead seams, fasteners and fine cracks; the rail signs retain high-contrast
amber. Floodgate walls use a tide-marked aggregate concrete motif, with warmer
warning accents against its deep teal waterworks steel. Orbital Nexus uses
modular inset spacecraft plates, vents and cyan/gold service markings rather
than a flat concrete wall. These are local procedural textures; no external
texture request is made at runtime.

## Accessibility and density pass

Afterlight City (Day/Night) now rotates generated building fronts toward an unobstructed playable street; the actual shared entrance collision and visible doorway use the same quarter-turn. Dustwater's church bell tower is aligned to a dedicated roof opening and has shared ladder-rung, mid-ring and top-ring collision, so the roof stairs lead to a climbable shaft rather than a decorative inaccessible tower. Breakwater's crane-side landing extends past the ladder crest, and tilted freight containers keep their climbable ramp treads while adding solid steel flanks. The player remains horizontally attached to a ladder until the last 0.8 m, where the top-step exit is free.

Verdant Ruins' deterministic jungle infill is denser outside the central combat plaza (199 rendered props, including 108 trees). Forest Warfare has 28 additional flank-biased trees; its small-tree foliage tiers overlap the trunk and preserve the taller emergent crowns. All generated ground scenery retains spawn, ladder and stair clearance, and Forest's static meshes remain batch-merged.

## Floodgate

Floodgate is a hydroelectric PvP arena for CTF, TDM and Kill Confirmed. Supported
squad sizes include 5v5, 7v7, 9v9 and 16v16; 7v7 is the recommended team size. It
has 16 distinct spawn positions per side, plus a 32-player FFA spawn layout.

### Layout and routes

- **Turbine hall:** Collision-backed roof, alternating generator banks and split
  switchgear. The central approach provides an actual line of fire to the dam.
- **Northern spillway:** Staggered baffles, a five-section dam at the northern
  border, four timed steam grates before collapse, and raised decks for the
  post-collapse fight.
- **Southern maintenance yard:** Freight containers, pallets and a 240-HP
  maintenance shutter; these remain safely outside flood waters.
- **Control bases:** Ground-level flags at x=±132 and deliveries at x=±148.
  Spawn screens and offsets prevent direct base-to-base sniping.

### Dam collapse and flood

Five linked orange/brown structural sections occupy the north playable edge at
z=-99 (boundary near z=-106), spanning x=-56 to x=56. The orange central core
and all four panels share 3,000 HP in a single authoritative pool. Fire into any
exposed section; bullets and explosive hits all contribute to the same health.
A 74-damage Marksman DMR requires 41 registered shots to break the dam. The
240-HP maintenance shutter is independent.

When the dam breaks, all five colliders disappear atomically and the reservoir
is released. The breach cannot reset or be farmed during the match. A large
white-capped flood front travels from z=-103 to z=-36 in 14 seconds. Ground-level
players caught in the moving front take 28 damage per 900 ms, are pushed south
at 10 units/s, and experience a 28% movement-speed reduction. Existing collision
still blocks pushes through walls.

After the surge, low ground inside x=±132 and z=-103..-36 remains flooded for
the rest of the match: 12% movement-speed penalty plus a southbound 2.4-unit/s
current. Outer side-spawn approaches (beyond x=±132), central/south lanes and
elevated decks higher than 2.2 units remain dry. Flooding does not make captures
or team spawns impossible. Timed steam grates stop activating once flood water
overwhelms the northern spillway.

### Freight-container changes

Four upright freight containers at x=±21 and ±88 topple as the flood arrives.
After a 3.2-second fall, they become traversable ramps with eight 0.42-unit
steps and a 3.36-unit-high landing, connecting to the existing northern
overlooks. From each overlook, an 18-tread upper flight rises to the turbine-hall
roof at 11 units, with both dynamic physics and visible geometry.

The upper treads and landing have thin collision slabs matching their metal
decking, permitting shots and ground-level movement underneath wherever existing
static walls and structures leave headroom. The lower fallen container shell and
its first eight risers remain solid. The containers slope north-low to south-high
to match their steps. Before the event they provide cover; while falling,
collision is absent; afterward stair and bridge collision is active. Online bots
replan against the new routes. Reduced flooded-path penalties and a
collision-checked direct fallback let them cross water when dry alternatives
are unreachable. Late joiners receive the correct phase.

### Damage, visuals and audio

All five dam faces develop progressively denser cracks at 80%, 60%, 40% and
20% remaining HP. Cracks are reusable geometry, not additional collision.
The breached wall disappears, torrent falls from the dam, an animated
water-and-foam front crosses the playable strip, spray follows the crest, and
a deep cyan inundation remains on the low ground. The visuals own no physics;
client and server both use `floodgateWaterEffect` for gameplay.

Flooded footsteps use a quieter, lower-pitched splash sound rather than a sharp,
dominant one. Nearby opponent splashes are attenuated by distance, with Silent
Steps and footstep settings respected.

Before collapse, four pressure vents use a 36-second shared repeating period,
with a 7-second warning and 8-second active steam window. Flashing grates
communicate the warning without HUD countdowns. After collapse, vents stop
dealing steam damage and the flood surge replaces them as the northern hazard.

There is no dam integrity, damage percentage or breach-complete HUD banner;
the collapse is communicated spatially. An out-of-date multiplayer-server
warning is allowed to prevent misleading gameplay after an incompatible
deployment. The breach time is recorded in the match environment clock and
replicated in each snapshot (`floodgateBreachAt`), so late joiners see the
correct wave phase or permanent flooded aftermath. Compatibility requires
`floodgateRulesVersion: 6` (updated flood movement and dynamic collision).
Deploying to GitHub `dev` alone does not update a running client/server.

### Implementation references

- Geometry, hazards and spawn points: `src/data/maps/floodgate.json`
  (`blueprint`; old split file is a migration snapshot)
- Colors and non-colliding machinery dressing: `src/data/maps/floodgate.json`
  (`theme`; old split file is a migration snapshot)
- Shared flood geometry/damage predicates: `src/lib/map-battle-events.ts`
- Server-authoritative breach time, flood damage, bot movement and timed-vent
  cancellation: `src/lib/game-server.ts`
- Client prediction, offline damage and bot navigation: `src/lib/fps-engine.ts`
- Reused meshes and advancing wave: `src/lib/floodgate-scenery.ts`
- Deterministic dynamic stairs and bridges: `src/lib/floodgate-topple.ts`
- Dam fracture layers: `src/lib/floodgate-dam-cracks.ts`
- Wet footsteps: `src/lib/sound.ts`

## Whiteout Depot

`whiteout_depot` is a snowbound freight depot and the sixth CTF choice, completing
two rows of three in the desktop map picker. It provides a smaller alternative
to Floodgate: a 256×148 bounding footprint, normal gravity, 3v3/5v5/7v7 teams
and twelve distinct rear spawn positions per side. It also supports TDM and
Kill Confirmed. FFA, Gun Game and Survival are unavailable.

### Layout and routes

- **North platform:** Boxcars sit beside two rails under a platform canopy.
  Windbreaks and freight stacks interrupt the tracks and platform sightlines,
  with room to weave around each obstacle.
- **Freight sheds:** Open-ended, roofed halls have side-door connections and
  staggered cargo stacks. Stair-accessible signal decks offer local elevation
  without a view across the whole map.
- **Service gallery:** The sheltered southern route has several exits to the
  sheds. A 180-HP maintenance hatch at the center opens a direct passage when
  breached; the surrounding routes remain traversable with it intact.

West/east bases mirror each other. Ground flags are at X=±92, delivery rings
at X=±108, both at Z=0. Spawns occupy X=±112/±122 under dispatch canopies,
with independent side exits and forward screens. Base signs and warm lamps
identify the dispatch rooms. Snow surfaces, blue-grey steelwork and amber
platform signs provide the theme without particle effects or new lights per
frame.

### Authoring and validation

Canonical geometry, spawns, hatch, visual theme, objective positions and
optional CTF spawn selection are in
`src/data/maps/whiteout_depot.json`. The former
`src/data/map-blueprints.json`, `src/data/map-themes/whiteout_depot.json`
and `src/data/ctf-layouts.json` are migration/reference snapshots. The unified
document uses the same generic objective contract as Verdant/Ridgefall. The map
has empty legacy cover, spawn and environment arrays, so no unrelated template
objects are inherited. Theme props use existing primitives; all gameplay solids
come from shared geometry.

Run `bun run content:validate` and `bun run typecheck`. Manually check spawn
safety, objective clearance, pickup/delivery routes for both sides, the
intact/breached gallery, sightlines and hatch state isolation. Horizontal
samples alone are not proof against every diagonal or elevated sniper angle.

Human playtests are still required at 3v3, 5v5 and 7v7: compare return times
from both sides, base camping, deck usefulness, the intact/breached gallery,
visibility against snow, KC tag retrieval and frame rate. Automated routing
proves reachability rather than balance.


## Search & Destroy

Bomb sites are placed beside meaningful cover or inside building interiors, rather
than exposed open-ground positions. Dustwater uses the saloon and depot interiors;
Verdant Ruins uses covered quarry/ruin positions; Ridgefall separates the sites
into the west furnace/forge area and east loading/storage area. This reduces
long sightlines that let one operator camp both objectives simultaneously.

When a planted bomb detonates and wins the round, the client plays an explosion
visual and sound at the bomb's final replicated position. The round outcome and
damage/scoring remain server-authoritative.

## Stair design limits

Every staircase in the game — interior, exterior, authored JSON or generated by a
builder — must let a player stand at full height on **every** tread. Geometry
that hangs lower than that (a roof slab, a mezzanine, a deck, a catwalk or a
railing) caps the flight: the player walks into its underside and can never
climb out. This was reported as "the stairs in buildings are unusable" on
Afterlight and Dustwater, but the rule is global and lives in one place:

`src/lib/stair-design.ts`

| Limit | Value | Meaning |
| --- | --- | --- |
| `STAIR_HEADROOM_M` | 1.8 m | standing height required above a tread |
| `STAIR_STEP_ALLOWANCE_M` | 0.55 m | geometry within one step of a tread is a landing to walk onto, not a ceiling |
| `STAIR_WELL_MARGIN_M` | 0.3 m | openings are cut wider than the tread so shoulders and camera clear the sill |
| `STAIR_CORRIDOR_MARGIN_M` | 0.5 m | a carved corridor must clear the actor capsule (0.45 m radius), not just the tread |
| `STAIR_WALL_MIN_HEIGHT_M` | 1.0 m | only bodies taller than this are walls; thin slabs above a tread are landings |

Three mechanisms enforce it:

1. **Builders** size their openings from the flight with `stairWellSpan()`
   (tread, run and rise), never from a fixed hatch square. The Afterlight city
   blocks cut their interior stairwell this way.
2. **The map compiler** runs `openStairCorridors(openStairWells(...))` over the
   final collision set (`applyMapFootprint` in `src/lib/map-footprint.ts`). Any
   slab, deck or railing that still caps a tread is split open into a stairwell,
   then any body standing *through* the flight is carved out of the corridor.
   This is what protects hand-authored JSON maps.
3. **`bun run content:validate`** fails if any compiled map caps or walls in a
   flight, so a regression cannot ship. `tests/stair-headroom.test.ts` and
   `tests/stair-corridor.test.ts` assert the same for every map, plus the repair
   passes' behaviour (flush landings untouched, capsule-width carve, identity
   preserved on split cover, deterministic, idempotent).

Ladders are deliberately excluded from the tread rule: rungs are climb volumes,
not surfaces you walk off (the traversal tests already require a clear hatch
above every ladder top). When a flight genuinely needs to pass a deck, author
the stair *beside* it and land on the deck edge — e.g. Breakwater's west stack
access climbs alongside the 6.4 m gantry instead of under it — because carving
an opening large enough would disconnect the walkway above.

### Lateral limit: a flight is a corridor

Headroom alone is not enough. A wall, railing, machine body or cover post can
stand through the treads, leaving the 1.8 m ceiling test satisfied and the
staircase unusable — the capsule is blocked at tread height while the flight
looks perfectly open. `findStairCorridorBlockages()` reports every tread whose
climbing corridor is intruded on:

- the body must reach higher than one step (0.55 m) above the tread, so low
  trim and plinths under the flight are walked over rather than reported;
- the body must start at or below that step height, so a slab hanging above the
  tread stays a *headroom* problem instead of being carved laterally;
- it must be at least `STAIR_WALL_MIN_HEIGHT_M` tall, so a landing flush with
  the crest is never mistaken for a wall;
- the test uses the player capsule at the tread centre, so a flight running
  flush past a facade without clipping it is legal.

`openStairCorridors()` then repairs it, repeatedly until the corridor is clear:
a body overhanging the flight is split around it (keeping its `ballisticId`
suffixes and its far edge), and a body entirely inside the corridor is removed —
a post inside a staircase is unreachable geometry nobody can stand next to.
Dustwater's water-tower flight, Compound's service stair and Bunker's mezzanine
hatch were all walled in by their own cover before this pass existed.

### Ladders: climb volumes, and agents that use them

Ladder rungs are **climb volumes, never solids**. `kind:"stair"` with
`ladder:true` is how every ladder in the game is built, so:

- rungs never carry weight — `botGroundHeight` and `botMoveBlocked` skip them,
  and a bot cannot stand on one any more than a player can;
- the player grabs one with `ladderAt()` and rides it at `LADDER_CLIMB_SPEED`
  (W/S, gravity suspended, jump to bail out); horizontal drift is held through
  the climb, then released within 0.8 m of the crest for a clean step-off;
- agents do the same. `botLadderAt()` mirrors the player's grab test,
  `botLadderClimb()` is the vertical step (up, down, or hold), and the stuck
  detector ignores bots that are climbing, because a climber makes no horizontal
  progress by design.

A ladder is only a *route* if it tops out somewhere. `botLadderLanding()`
requires a real surface within a step of the crest and within a stride of the
column (`BOT_LADDER_LANDING_REACH`); a ladder that ends in mid-air offers no
edge, and bots will not hover on it. The router offers ladders as two nodes —
walk to the foot (`BOT_LADDER_FOOT_REACH`), then climb to the landing — priced
by the climb, and only when the route actually changes level
(`|goal.y − start.y| ≥ 0.8`), so flat chases never pay for the check.

`tests/bot-ladders.test.ts` covers the physics (grab, climb rate, crest clamp,
hanging, sliding, landings, mid-air refusal) and climbs the shipyard crane
end-to-end on real geometry. `tests/bot-traversal-parity.test.ts` requires every
ladder column to lead somewhere a walking agent can stand, and every
ladder-served deck to be reachable. Today that is 10 columns — Forest Warfare's
eight tree ladders, Breakwater's crane and Dustwater's church tower — and the canopy above them
(180 elevated surfaces) is fully walkable by agents once they are up.

One support rule matters here: a floor that is already level with a bot's feet
supports it at capsule contact (`PLAYER_RADIUS`), the same way a step does. The
canopy decks are built from 0.2 m plank strips, and a centre-only ground test
left agents falling through gaps a player simply walks over. The rule applies
only to floors at foot level — never to a step *up* — so no agent can climb
outside the edge of a roof or a crate.
