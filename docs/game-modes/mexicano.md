# Mexicano

## What It Is

Mexicano is a dynamic mixer. The first round is random, then later rounds are generated from the live leaderboard. Stronger performers are pushed into tougher matchups, which makes games more balanced as the event progresses.

Common external descriptions use rank-based grouping from the second round onward. A classic pattern is 1 and 3 versus 2 and 4, then 5 and 7 versus 6 and 8, and so on. Padel Companion supports that pattern, but defaults to an "optimal" strategy that can avoid repeated partners and reduce team imbalance.

## Website Behavior

Route: `/tournament/generator`

Format value: `mexicano`

Main implementation:

- `src/lib/tournament/scoring/mexicanoGenerator.ts`
- `src/lib/stores/tournament.svelte.ts`
- `src/lib/components/tournament/PreferredPartners.svelte`
- `src/lib/components/tournament/TournamentConfig.svelte`

Minimum setup:

- At least 4 players.
- Courts are capped at `floor(playerCount / 4)`.
- Recommended default is 8 to 16 players, 2 to 4 courts, total points to 24.

## First Round Logic

`generateMexicanoFirstRound`:

1. Builds player entities, respecting preferred partners as indivisible pairs.
2. Shuffles entities.
3. Selects entities that fit on the active courts (`selectEntities`, prioritizing fewest matches played + rotation credit).
4. Pairs entities into court matches (`createMatches`).
5. Places unselected players into byes.

Preferred partner behavior:

- If two players are marked as preferred partners and both are available, they enter the round as a pair.
- If one preferred partner is excluded by manual rest, the other can still play as a single.
- Before starting, `setupStartError` blocks a roster where fixed pairs leave a single player who cannot form any 4-player match.

## Next Round Logic

`generateMexicanoNextRound`:

1. Starts from the current leaderboard.
2. Excludes manual byes (matched by `String(player.id)`).
3. Builds singles and preferred-partner pair entities.
4. Prioritizes players or pairs with fewer `played + rotationCredit`, then more byes (`selectEntities`).
5. Ranks selected entities using the canonical standings comparator (`rankingCriteria`, points, wins, draws, fewer points conceded).
6. For explicit rank strategies (`oneThree`, `oneTwo`, `oneFour`), forms 4-player rank blocks by standings first and applies the strategy (falling back within that block of 4 when `strictStrategy` is false).
7. For `optimal`, searches nearby skill bands (using median gap allowance across all adjacent standings, including zeros) to minimize partner/opponent repeats and point imbalance.
8. Assigns courts, respecting valid `lockedCourt` assignments when present.

## Pairing Strategies

Configured in `src/lib/components/tournament/TournamentConfig.svelte`:

| Strategy   | Meaning inside each rank group of 4                                   |
| ---------- | --------------------------------------------------------------------- |
| `optimal`  | Minimize repeated partners first, then minimize team point imbalance. |
| `oneThree` | 1 and 3 versus 2 and 4.                                               |
| `oneTwo`   | 1 and 2 versus 3 and 4.                                               |
| `oneFour`  | 1 and 4 versus 2 and 3.                                               |

`maxRepeats` limits how often the same partner pairing should repeat. `strictStrategy` forces a selected non-optimal pattern even if it violates the repeat limit or immediate-partner check.

## Scoring And Ranking

Mexicano uses individual accumulated points:

- Each player receives the points scored by their team.
- Total points decide the standings by default. If players have equal points, compare wins, then draws, then fewest points conceded. Players still tied share the place.
- If the organizer selects a different ranking criterion (`avgPoints`, `wins`, `winRatio`, `pointRatio`), compare that first using exact rational comparisons, then apply the same tiebreak sequence.
- The live leaderboard and selected ranking criterion control future pairings.
- Byes increase `byeCount`, and late entrants receive `rotationCredit` so fair rotation is preserved.

## Good Fit

Use Mexicano when:

- The group has mixed skill levels.
- You want rounds to become more competitive over time.
- You want flexible event length rather than a fully precomputed schedule.

## Sources

- App code: `src/lib/tournament/scoring/mexicanoGenerator.ts`
- PadelFast Mexicano: https://www.padelfast.com/formats/mexicano
- Padel Americanos format overview: https://padelamericanos.com/
