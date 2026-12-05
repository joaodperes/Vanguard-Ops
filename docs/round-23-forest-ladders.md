# Round 23 — Forest climbs, canopy continuity, Gun Game ergonomics

## Why the forest ladders only "worked" when you spammed jump

The climb volume was never missing. `ladderAt()` found every rung on all eight
giants; the problem was geometric:

| | before | after |
| --- | --- | --- |
| trunk collision half-extent | `trunkRadius` (0.45 narrower than the drawn bole) | `trunkRadius + 0.45` |
| ladder column offset | `trunkRadius + 0.75` | `trunkHalf + 0.6` |
| distance from bark face to the climber's centre | **0.30 m** — inside the body | 0.60 m |
| rung axis | rails/rungs drawn on the wrong axis for the face | rails at `z ± 0.55`, rungs spanning Z |
| grab reach (Z) | `0.14 + 0.45` | `0.55 + 0.45` |

A body is 0.9 m across. Any frame in which the player pressed into the ladder
put them inside the trunk collider, which shoved them back out of the grab
window: the only way to stay on the rungs was to leave the ground, so "climbing"
degenerated into jump-spam. With the column at `trunkHalf + 0.6`, walking into
the ladder parks the body *inside* the grab window and the trunk only stops it
— hold forward and the climb starts, no jump input.

## Climbing down

`ladderAt()`/`botLadderAt()` used to skip any rung at or below the feet ("you are
standing on it"). At the crest every rung of the column is at or under the feet,
so a player who had topped out could not grab the ladder again. Rungs up to
`0.9 m` below the feet now count, and the vertical collision query uses the
*next* feet position, so a step down is never arrested by the deck lip the body
just left.

The hatch is also wider (`FOREST_HATCH_HALF 1.2 → 1.6`) and its inner lip stops
at the bark, while the trunk collision now runs all the way to the deck surface:
the old `top - 0.48` trunk left a waist-deep notch in the middle of every deck.
The hatch never reaches the rim, so its outer lip always has 0.7 m of decking
behind it — no more 10–35 cm fringe pieces beside the ladder foot.

## Continuous canopy decking

Three separate causes of "disconnected rock slabs":

1. **Deck seams.** Hub deck rows overlapped by 5 cm at the same height: two
   coplanar top faces on every seam. That overdraw *is* the flicker seen from the
   air. Rows are now butt-jointed.
2. **Slab profile.** Pathway decking was 20 cm thick with 40 cm risers, so each
   step's lip was taller than the slab itself and every joint showed daylight.
   Now 34 cm thick with 16 cm risers.
3. **Junctions.** Runs butted against a *round* rim measured at the hub's widest
   chord, leaving 20–25 cm of air wherever the run was wide or off-centre, and
   the L-bend let both legs cover the corner at different heights. Runs are now
   pulled 10 cm inside the rim (an overlap, not a butt joint) and the corner
   belongs to the second leg only.

## Woodland spread

A second scatter pass samples the border belt (the wing ends and the long side
edges) instead of the whole rectangle, so the trees run out to the ridge: 232
props (was 104), 89 trees, 33 props beyond |x| 109, 30 beyond |z| 40.

## Breacher sight

Its rear exhaust bell was 12.6 mm shy of its own sight axis, so the body filled
the middle of the ADS picture. The bell is trimmed inside the shared 2 cm
clearance and the platform no longer needs the "centred by design" exemption.

## Gun Game attachment note

Each tier rolls its own kit. `gungameAttachmentNames` publishes exactly the slots
that were fitted, and the HUD lists them beside the ammo for 4.5 s after a swap
in light text. Bare tiers show nothing, so the note can never imply a fixed
loadout.

## Gun Game launcher: "only the first projectile fires"

Two defects behind one symptom (reported on the launcher tier in both modes):

1. The shooter's own rocket was drawn from the **server echo** of the shot, and
   the client ignores echoes whose attacker is itself. So the only rocket that
   ever appeared was the one fired before the client had learned its own id;
   after that every later rocket spent ammo and drew nothing. The local spawn now
   happens in both modes (online damage stays server-authoritative, and the self
   echo stays ignored so one shot still draws one rocket).
2. A shot fired from inside a cover volume (deck hatch, doorway) started the
   impact ray inside a box: `maxT` collapsed to ~0, so the projectile lived for a
   single frame at the camera. A non-finite or sub-20 cm impact distance is now
   floored at 1.6 m.
