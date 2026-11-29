# Winners Court

## What It Is

Winners Court is Padel Companion's king-of-the-hill mode. Winners move toward the top court, losers move down or toward the queue, and the goal is to finish on or keep defending the top court.

External padel references call nearby formats King of the Court or Winners lane. There is no single official governing rulebook for this social format; venues vary the queue, scoring, and partner-splitting rules.

## Website Behavior

Route: `/tournament/winners-court`

Main implementation:

- `src/routes/tournament/winners-court/+page.svelte`
- `src/lib/tournament/winnersCourt/winnersCourtCore.ts`
- `src/lib/components/tournament/WinnersCourtView.svelte`

Minimum setup:

- At least 4 players total (supports non-multiples of 4; overflow players wait in the standby queue).
- In multi-pool engine calls, each pool needs at least 4 players (pool IDs are generated dynamically as `A`, `B`, `C`, ...).
- The `/tournament/winners-court` UI runs single-pool mode with a configurable court count (`1..floor(players.length / 4)`).

## Setup Options

| Option          | Behavior                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------- |
| Pool count      | Single pool (`A`) in the UI; engine supports arbitrary pools labelled `A`, `B`, `C`, etc. |
| Courts per pool | Single pool can choose courts (`1..floor(players / 4)`); multi-pool uses `courtsPerPool`. |
| Twist           | Rotates partners on each court while avoiding immediate/repeated teammates.               |

## Initial Generation

`generateWinnersCourt`:

1. In multi-pool mode, filters players by `side` (`A`, `B`, `C`, ...) and shuffles each pool.
2. In single-pool mode, ignores `side` and shuffles everyone into pool `A`.
3. Creates up to `courtsPerPool[pid]` courts with four players per court (two pairs).
4. Places remaining players into the pool `queue`.

## Round Advancement

`advanceRound`:

1. Requires every court in the pool to have a decisive winner (`1` or `2`; `recordCourtResult` also accepts `null` to clear/toggle a selection before advancing).
2. Collects all winning teams' players and losing teams' players.
3. Saves the completed courts to `history`.
4. Rotates rest by total appearances plus `rotationCredit` (`played + rotationCredit`) so a winning streak cannot monopolize a court and late entrants (`queueLatePlayer`) join fairly.
5. Places the active players onto courts in `winners -> queue -> losers` promotion-stack order.
6. If Twist is enabled, selects the partner pairing on each court that minimizes immediate and historical partner repeats.
7. Places overflow players into `queue` and increments the pool round.

This implementation is a promotion stack, not a strict per-court one-step ladder. Winning players are placed ahead of queued players and losing players for the next round.

## Scoring

The app records only which team won each court before advancing. If a match is tied, the organizer should play a deciding point or use a house rule to choose a winner.

## Good Fit

Use Winners Court when:

- You want fast, high-energy rounds.
- Players like promotion and relegation pressure.
- You have enough courts for most players to stay active.
- You want natural skill separation over time.

Use Twist when partner variety matters.

## Sources

- App code: `src/lib/tournament/winnersCourt/winnersCourtCore.ts`
- PadelFast Winners lane: https://www.padelfast.com/formats/winnerslane
- Live For Padel King of the Court: https://www.liveforpadel.com/blog/padel-king-of-the-court
