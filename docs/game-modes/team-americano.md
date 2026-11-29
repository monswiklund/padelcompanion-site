# Team Americano

## What It Is

Team Americano is the fixed-team version of Americano. Instead of individual players rotating partners, each entered item is treated as a team and plays round robin matches against the other teams.

External Americano references describe Team Americano as the same structure as individual Americano, except competition happens in predetermined teams.

## Website Behavior

Route: `/tournament/generator`

Format value: `team`

Main implementation:

- `src/lib/tournament/scoring/americanoCore.ts`
- `src/lib/tournament/ui/setup/scheduleGeneration.ts`
- `src/lib/stores/tournament.svelte.ts`
- `src/lib/components/tournament/TournamentConfig.svelte`

Product status:

- Fully supported in `/tournament/generator` (`Team` format option) and via `?format=team`.

## Scheduling Logic

`generateTeamSchedule` creates a fixed round robin over team entries.

Algorithm:

1. Copy the team list (excluding byes).
2. Generate every team-v-team pairing via `roundRobinPairs` (circle method).
3. Split rounds across the available courts and pack overflow fixtures with `packMatches` and `orderRounds`.
4. When a shorter `bookedRounds` limit is set, balance team appearances inside the booked rounds while keeping every original fixture in the full draw.
5. Each match is represented as `team1: [team]` versus `team2: [team]`, with unused teams recorded in `byes`.

This is 1v1 at the schedule entity level because each "player" record is actually a full team name or team entry.

## Scoring And Ranking

The app uses the same scoreboard and leaderboard pipeline as Americano:

- Team entries receive their scored points and opponent points (`pointsLost`).
- Wins, losses, draws, played count, and `playedAgainst` are tracked.
- Standings use the active ranking criterion (`points` by default, or `avgPoints`, `wins`, `winRatio`, `pointRatio`), breaking ties by points, wins, draws, and fewer points conceded, with shared ranks for exact ties.

## Good Fit

Use Team Americano when:

- Pairs should stay together all event.
- You want a complete round robin.
- You have 4 to 8 teams and enough court time.

It is less suitable when you want player mixing or self-balancing competitive rounds.

## Sources

- App code: `src/lib/tournament/scoring/americanoCore.ts`
- PadelFast Americano, Team Americano section: https://www.padelfast.com/formats/americano
