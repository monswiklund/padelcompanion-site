# Americano

## What It Is

Americano is a social individual tournament played in pairs. Players rotate partners and opponents through a fixed schedule. The event normally ends when everyone has partnered with everyone at least once, or when the organizer stops after a chosen number of rounds.

External format references describe Americano as individual competition inside doubles matches: teams change each match, every rally point counts, and the player with the highest accumulated total wins.

## Website Behavior

Route: `/tournament/generator`

Format value: `americano`

Main implementation:

- `src/lib/tournament/scoring/americanoCore.ts`
- `src/lib/tournament/scoring/manualRest.ts`
- `src/lib/stores/tournament.svelte.ts`
- `src/lib/tournament/ui/setup/scheduleGeneration.ts`
- `src/lib/tournament/booking.ts`

Minimum setup:

- At least 4 players.
- Courts are capped at `floor(playerCount / 4)`.
- Recommended default is 8 players, 2 courts, total points to 24.

## Scheduling Logic

`generateAmericanoSchedule` builds the full schedule before the tournament starts.

Algorithm:

1. For exactly 8 players, use the 7-round whist design (`EIGHT_PLAYER_ROUNDS`) where every player partners every other player once and faces every other player twice.
2. For all other field sizes, generate a complete partnership cycle with `roundRobinPairs` (circle method) and add the minimal regular set of extra partnerships for `4k + 2` and `4k + 3` rosters so total games per player stay equal.
3. Pair partnerships into doubles matches via `pairTeams` and minimize repeated opponents (`exposureCost`), then run opponent-swap passes while preserving every partnership.
4. When `balanceByLevel` is enabled, exchange opponents between matches to balance team skill sums (1–10, default 5) without breaking partnerships or coverage.
5. Pack court-limited rounds (`packMatches`), smooth idle runs (`orderRounds`), and if a shorter `bookedRounds` limit is given, `prioritizeBooking` / `repackBooking` (using `BigInt` masks for any roster size) balances appearances inside the booking without dropping any fixture from the full draw.
6. Manual rest (`scheduleAfterRest`) pulls playable matches forward for one round and repacks remaining deferred fixtures cleanly with `packMatches` and `orderRounds`.

Important implementation detail: because court count can truncate a logical round, players can receive byes even when the total player count is even.

## Scoring And Ranking

Americano uses individual accumulated scoring:

- A player's team score is added to that player's total points.
- The opponent score is added to `pointsLost`.
- Wins, losses, and draws are tracked from the recorded score.
- By default, total points decide the standings. If points are equal, compare wins, then draws, then fewest points conceded. Players still tied share the place.
- If the organizer selects a different ranking criterion, compare that first, then apply the same sequence.

Example with total points to 24:

- Team A wins 14-10.
- Both Team A players receive 14 points and a win.
- Both Team B players receive 10 points and a loss.

## Good Fit

Use Americano when:

- The group wants a fair social mixer.
- Player levels are reasonably close.
- Predictable duration matters.
- Everyone should meet many different partners.

Avoid or split groups when skill gaps are very large; Mexicano usually handles mixed levels better.

## Sources

- App code: `src/lib/tournament/scoring/americanoCore.ts`
- PadelFast Americano: https://www.padelfast.com/formats/americano
- PadelFast Round Robin: https://www.padelfast.com/formats/roundrobin
