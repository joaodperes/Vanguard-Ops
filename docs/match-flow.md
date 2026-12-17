# Room and match flow

Rooms retain their ID, password, roster, teams and host through the results
screen. The room connection belongs to the client session rather than the 3D
engine. Each round gets fresh server state and a fresh client engine so scores,
Survival upgrades, destruction, projectiles and other effects cannot carry over.
Reattaching a view on the same connection is idempotent. Leaving for match setup,
the menu or Armory leaves the group. Closing the tab or losing the connection
removes the member; the next connected human inherits host duties. Empty rooms
are reclaimed after a short grace period. Occupied results rooms persist while
players review rewards.

The lobby and results screen offer three map choices (fewer where necessary):
the current arena for a rematch and compatible alternatives. Alternatives support
the room's mode and player count. Each connected human has one changeable vote;
departed votes are removed. The host starts the next round. Most votes win, ties
follow candidate order (current arena first), and no votes keep the current arena.
Votes close on launch. Every connected player's results must finish saving before
the next round can launch.

Copy room link creates a `?room=<id>` invitation while preserving the deployment
path and gateway parameters. Passwords are omitted. After account/guest choice,
the recipient sees the invited room in the browser and uses the ordinary team
and password dialog. Full, expired and between-round rooms display an unavailable
message with refresh available. Clipboard failure exposes a selectable link.

Kill Confirmed room settings include a configurable dropped-dogtag lifetime:
10, 15, 25, 30 or 45 seconds, or **Infinite**. Infinite tags remain available
until collected; the default remains 25 seconds. The room protocol represents
the Infinite choice with `-1` and broadcasts a JSON-safe non-expiring timestamp.

The room protocol includes `createRoom`, `listRooms`, `joinRoom`, `voteMap`,
`readyNextRound`, `roomStatus` and `roundLaunched`. Deploy frontend and game
server together and restart the server. No catalogs or database schema change.
Rooms remain in-memory and do not survive a server restart. Losing a results
connection requires returning to match setup to rejoin an available room.

## Most Wanted (`bounty`)

A free-for-all with one public target. A single operative carries the mark — the
Most Wanted — and the whole lobby can see who they are and what they are worth.
Dropping them banks the bounty for the killer; every other kill pays a single
point. The mark then moves to the hottest living operative, so the match keeps
producing a focal point instead of flattening into a kill tally.

**Scoring is per operative, not per team, and it is bounty points — not kills.**
A mark is worth 3 when the mark lands and 2 more for every 20 s the carrier
stays alive, so the scoreboard moves in +1s and +3..15s. `isFreeForAllMode`
covers this mode, so every hostility check treats all other operatives as
enemies: no friendly fire rules, no team-mate targeting, no team score. The
first operative to the score limit ends the match.

The rules live in `src/lib/bounty-rules.ts` and are pure, so the server, the
offline engine and the HUD all read the same numbers:

| | |
| --- | --- |
| opening bounty | `BOUNTY_BASE_VALUE` (3) |
| growth | `+BOUNTY_ESCALATION_STEP` (2) every `BOUNTY_ESCALATION_MS` (20 s) alive and marked |
| ceiling | `BOUNTY_MAX_VALUE` (15) |
| ordinary kill | `BOUNTY_KILL_POINTS` (1) |
| default match | 40 points, 8 minutes |

Notes that matter when changing it:

- **The clock is per mark, not per player.** Re-marking the same operative keeps
  their clock running, so a wanted player cannot reset their own value by dying
  and returning; a new target starts at the base value.
- **The mark is reconciled on the room tick.** A target who dies, disconnects or
  is otherwise no longer in the match is replaced immediately, so the mode always
  has something to hunt. `bountyReconcile` returns the same object when nothing
  changed, which is what keeps that tick free.
- **It is deliberately map-agnostic.** `mapAllowedForMode` short-circuits to true
  for this mode: it asks nothing of a map beyond two spawn pools, so a layout
  pass cannot orphan it. Disabled maps (currently Dustwater) stay disabled.
- **The mark is a body, not a label.** A chevron-and-ring marker hangs over the
  marked operative so the lobby can see who is being hunted; it is hidden when
  the local player carries the mark (they get the warning banner instead) and
  whenever the target is dead.
- **The banner names the mark.** It reads `MOST WANTED`, the operative's name and
  `+N PTS`. When the player is the mark it reads `You`, the same value, and a
  separate "break line of sight to survive" line — an instruction never takes the
  name slot, because that reads as a scoring rule.
