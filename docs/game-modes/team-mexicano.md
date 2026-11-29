# Team Mexicano

## What It Is

Team Mexicano keeps fixed teams together but uses Mexicano-style dynamic matchups. Teams are ranked after each round, and the next round is built from the current standings.

External references describe Team Mexicano as Mexicano rules applied to predetermined teams.

## Website Behavior

Route: `/tournament/generator`

Format value: `teamMexicano`

UI access: choose `Team Mex` in `/tournament/generator` (or `?format=teamMexicano`).

Main implementation:

- `src/lib/tournament/scoring/teamMexicanoGenerator.ts`
- `src/lib/components/tournament/TournamentConfig.svelte`
- `src/lib/stores/tournament.svelte.ts`

Minimum setup:

- At least 2 team entries.
- Court capacity is based on 2 team entries per court.

## First Round Logic

`generateTeamMexicanoFirstRound`:

1. Shuffles all team entries.
2. Creates matches from adjacent pairs.
3. Fills courts up to the configured court count.
4. Places remaining teams into byes.

Each match is represented as `team1: [team]` versus `team2: [team]`.

## Next Round Logic

`generateTeamMexicanoNextRound`:

1. Excludes manual byes (matched by `String(team.id)`).
2. Prioritizes teams with fewer `played + rotationCredit`, then more byes (`fairness`).
3. Ranks teams using the canonical standings comparator (`rankingCriteria`, points, wins, draws, fewer points conceded).
4. Applies the selected pairing strategy (`optimal` with median-gap allowance across all adjacent standings, lookahead, and opponent-swap repair; or explicit rank patterns `oneTwo`, `oneThree`, `oneFour`).
5. Sorts final match pairs descending by combined standing/points so Court 1 receives the top-ranked matchup rather than rested 0-point teams.
6. Places manual byes and unused teams into byes.

## Pairing Strategies

| Strategy   | Meaning                                                                               |
| ---------- | ------------------------------------------------------------------------------------- |
| `optimal`  | Pair closest ranked teams while trying to respect repeat limits from prior opponents. |
| `oneTwo`   | 1 versus 2, 3 versus 4.                                                               |
| `oneThree` | 1 versus 3, 2 versus 4.                                                               |
| `oneFour`  | 1 versus 4, 2 versus 3.                                                               |

Repeat avoidance reads `playedAgainst`, which is populated by the shared leaderboard update after each completed match.

## Scoring And Ranking

Team entries accumulate points from their match score. The next round uses the updated team leaderboard and active `rankingCriteria` (`points` by default, or `avgPoints`, `wins`, `winRatio`, `pointRatio`), with ties broken by points, wins, draws, and fewer points conceded and shared ranks for exact ties.

## Good Fit

Use Team Mexicano when:

- Pairs should stay together.
- The group has uneven team strength.
- You want competitive balancing without changing partners.

## Sources

- App code: `src/lib/tournament/scoring/teamMexicanoGenerator.ts`
- PadelFast Mexicano, Team Mexicano section: https://www.padelfast.com/formats/mexicano
- Padel Americanos format overview: https://padelamericanos.com/
