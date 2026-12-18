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
Dropping them banks the bounty for the killer. The mark then moves to the hottest
living operative, so the match keeps producing a focal point instead of
flattening into a kill tally.

**Scoring is per operative, not per team, and it is bounty points — not kills.**
A mark is worth 3 when the mark lands and climbs +1 per 20 s carried and +1 per
kill made while carrying it, capped at 15. `isFreeForAllMode` covers this mode,
so every hostility check treats all other operatives as enemies: no friendly
fire rules, no team-mate targeting, no team score. The first operative to the
score limit (default 100) ends the match.

| event | pays |
| --- | --- |
| ordinary kill | +1 |
| kill made while you ARE the Most Wanted | +2 at first, +1 per 20 s marked and +1 per kill already made in that state, capped at +8 |
| dropping the Most Wanted | the mark's full value, 3 … 15 |
| under `mostWantedOnly` | only the second row scores |

The lobby's **Scoring** choice picks between `standard` and `mostWantedOnly`;
under the latter, ordinary kills and killing the mark are worth nothing and the
only way to score is to be hunted and survive it. `BOUNTY_SCORING_LABELS` owns
the copy for both.

Notes that matter when changing it:

- **The acceleration state belongs to the mark, not the player.** `killsAsMark`
  lives on the mark and dies with it, so a mark's bonus resets when they are
  dropped — which is what stops a leader who is marked repeatedly from banking
  an ever-growing multiplier.
- **`bountyAward` takes the killer**, because what a kill pays depends on who
  made it, not only on who died.
- **The mark is reconciled on the room tick.** A target who dies, disconnects or
  is otherwise no longer in the match is replaced immediately, so the mode always
  has something to hunt. `bountyReconcile` returns the same object when nothing
  changed, which is what keeps that tick free.
- **It is deliberately map-agnostic.** `mapAllowedForMode` short-circuits to true
  for this mode: it asks nothing of a map beyond two spawn pools, so a layout
  pass cannot orphan it. Disabled maps (currently Dustwater) stay disabled.
- **The mark is a body, not a label.** A chevron-and-ring marker hangs over the
  marked operative; it is hidden when the local player carries the mark and
  whenever the target is dead. The radar shows nobody as friendly: contacts
  appear only when gunfire reveals them.
- **The HUD scores in PTS.** The band shows `PTS n / limit` and, in the banner,
  the mark's payout — or, when the player carries it, what their own kills pay.
