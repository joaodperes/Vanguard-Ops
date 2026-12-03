# Round 25 — Melee weapons: blade shapes and swing feel

Melee was the last family still built out of plain boxes, and the swing curves
were all one symmetric sine. Three weapons were called out: the tactical knife
(blunt end, cleaver-like swing), the machete (no flare toward the tip) and the
hammer (no hammer-looking head, striking face sideways, one-handed, slow
top-down swing).

## The models

All three blade profiles are now authored outlines extruded into a plate, so the
silhouette is a shape instead of a box. The profile is built in the shape's own
XY plane and rolled so the flat faces the eye while the length still runs down
the model's `-Z` — the axis the swing poses rotate around.

| weapon | before | after |
| --- | --- | --- |
| tactical knife | 2.5 × 5 cm box, square end at `z = -0.34` | drop-point outline from the ricasso to a point at `z = -0.33`, swedge, choil, guard, pommel |
| machete | 3 × 6 cm box | Latin-pattern outline: 5.6 cm at the hilt, **10 cm through the belly**, clipped point |
| hammer | 28 × 15.5 × 19 cm box lying across **X**, plus a small grip block | double-faced maul head 15 × 17 × 21 cm with a proud striking plate at the leading end, iron eye, and a 0.98 m haft |

The hammer head's axis is the swing axis (`-Z`), not `X`: the face that hits is
the face that leads, instead of a cheek. The haft is long enough for two fists
and both hands are drawn — the support fist and forearm are added to the
viewmodel for two-handed melee (`meleeUsesTwoHands`), and the hold pose pulls
the weapon in from the right edge (`x -0.16`) so both grips are on screen.

## The swings

`meleeSwingPose()` now has a shape per weapon rather than a sine per style:

- **knife — thrust.** The hold is no longer upright (`π/2.9 ≈ 62°` for every
  melee weapon): the knife is carried point-forward at `0.86 rad` and rolled so
  the flat reads. The strike punches out along the view axis in the first
  quarter of the swing (`z -0.52`, levelling the blade from `0.86 → 0.31 rad`)
  and is drawn back for the rest. Against the machete's chop the rotation per
  unit of travel is less than half.
- **hammer — charge, then crash.** `meleeSlamDrive()` is a three-phase curve:
  a lift that decelerates into the hold (`0 → 46%`, ending `0.42` behind the
  shoulder, with a tremble at the top), then a cubic crash across a 20% window
  (`46 → 66%`), then a weighted settle. The crash is more than **5× faster**
  per unit of progress than the wind-up. The visual swing is also capped
  (`meleeSwingMs`, 971 ms → 640 ms): drawn over the full fire-rate cooldown the
  same motion is a slow sweep again.

Both are the same `meleeSwingPose()` entry point used by slot 3 and quick-melee
(`F`), so the poses match whichever way the weapon is swung.

## Tests

`tests/melee-weapon-shapes.test.ts` builds the real geometry through
`buildMeleeWeaponParts()` and measures the **projected silhouette** — height per
station along the blade — because that is what the player judges, and because
triangle-level slice cuts are unreliable on extruded caps. It pins:

- the knife is under 2 cm tall 1 cm from its end and over 4.5 cm tall mid-blade
  (a box blade keeps its full width to the tip);
- the machete's belly is more than 1.4× its ricasso and its widest point sits
  out near the end;
- the hammer's striking face is wider than 14 cm across the swing plane, its
  head is deeper than 18 cm along the haft, and the haft is longer than 85 cm;
- the hold is two-handed and centred, the knife's hold is forward of upright,
  the knife's strike travels > 0.45 m with under 60% of the machete's rotation;
- the slam's wind-up lifts, its crash window is under 25% of the swing and more
  than 4× faster than the charge, it bottoms out and settles to rest.
