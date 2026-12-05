# Round 28 — Gun Game tier kit, permanently visible (and a launcher verdict)

## What changed

### 1. The attachment list is permanent
Round 23 showed the tier's rolled attachments beside the ammo for
`GUNGAME_ATTACHMENT_NOTE_MS = 4500` ms after a swap, and hid it during the
pre-match countdown. That window is gone. The list now stays on screen for the
whole tier, including the countdown, because the tier kit is the only way to
know what the gun in your hands actually has fitted — it is gameplay
information, not a notification.

- `GunGameAttachmentFyi` is now a **pure render**. The `useState` key, the
  `setTimeout`, the `useEffect` and the `preMatchCountdown` gate are all
  removed. That also retires the stale
  `// eslint-disable-next-line react-hooks/exhaustive-deps` that was sitting on
  the effect (and the `react-hooks/set-state-in-effect` error that appeared if
  it was simply deleted).
- The inline duplicate list that used to sit inside the ammo pill is removed.
  During a match both lists previously rendered for the first 4.5 s of a tier,
  so making the note permanent would have printed the kit twice.
  `hud.gungameAttachmentNames` is now referenced in exactly one place, and a
  test pins that.
- Bare tiers still say nothing (the roll is optional: 0–4 slots). The note
  never implies a fixed loadout.

### 2. A launcher verdict, because a painted warhead proves nothing
The local client draws its own rocket the instant the trigger is pressed
(round 23's fix), in **both** online and offline matches. So "I saw a rocket"
can no longer distinguish:

- the server accepted the shot and resolved splash damage, from
- the server silently dropped the shot before any damage code ran.

`launcherShotWatch` closes that gap. On an online explosive shot the engine
records `{weaponId, at, confirmed:false}`; the server echoes `shotFx` for every
accepted shot, so an echo carrying our own attacker id and that weapon id flips
it to `confirmed`. The HUD renders the verdict under the tier kit for
`LAUNCHER_REPORT_MS = 6000` ms:

| state | HUD text | meaning |
| --- | --- | --- |
| pending (< 900 ms) | `RL-7: firing…` | echo still in flight |
| confirmed | `RL-7: splash confirmed` | server resolved the shot |
| rejected | `RL-7: shot dropped by server` | no echo: the shot never reached the splash code |

`LAUNCHER_REPORT_SETTLE_MS = 900` is the window before a missing echo counts as
a rejection (a loopback LAN echo lands in single-digit ms; 900 ms is generous).

## Launcher lead for the open rocket report
While chasing the bug, the Gun Game launcher tier turned out to be a **random
standard launcher**, not always the RL-7. One probe run produced
`launcher_breach` as the tier. Its numbers:

| launcher | catalog damage | splash radius | best splash factor | best hit |
| --- | --- | --- | --- | --- |
| `launcher_breach` | 74 | 2.9 | 0.95 (direct hit) | **~70** |
| `launcher_rocket` | 176 | 1.9 | 1.32 (≤0.55 u) | ~232 |
| `launcher_swarm` | 52 | 9.5 | ~1.0 | ~52 |

With `MAX_HEALTH = 100`, a **direct Breach hit cannot kill a full-health
target** — it leaves them at ~30 HP and the tier's magazine is 2 rounds with a
3.7 s reload. A player who lands a Breach round on a bot and sees it survive
will report "the rocket does no damage", and the splash code is behaving
exactly as designed. The RL-7 in the same slot one-shots.

That makes the report bimodal, and the new HUD line separates the halves:

- `shot dropped by server` → the server never reached the splash code
  (pre-branch gate: ammo, reload lock, weapon mismatch). That is a bug.
- `splash confirmed` but the target lives → the damage was *balanced*, not
  broken: check which launcher the tier rolled before touching anything.

Launcher balance itself was deliberately not touched: the TTK audit pins
per-launcher lethality, and this round is about making the tier readable.

## Verification
- `bun run typecheck` — clean.
- `bunx eslint .` — 0 errors.
- `bun test` — 354 pass / 43 files.
- `next build` — compiled.

## Test pins updated
`tests/gun-game-loadout.test.ts` → "Gun Game attachment display is permanent,
one per line, and names the launcher verdict" now asserts the timer constant and
the countdown gate are gone, that the list is rendered exactly once, that it is
still one-per-line, and that the engine's watchdog and settle window exist.
