# SPEC.md

§G
game-mode engines match docs + padel format findings; tests guard every mode.

§C

- svelte app source of truth: `src/lib/tournament/**`
- react archived: `legacy/react/src/**`
- docs source: `docs/game-modes/*.md`
- social scoring: total points | race | timed
- bracket/winners court: decisive winner; tie → no advance
- FORMAT.md absent; caveman skill grammar applied

§I

- mode: Americano → `src/lib/tournament/scoring/americanoCore.ts`
- mode: Team Americano → `src/lib/tournament/scoring/americanoCore.ts`
- mode: Mexicano → `src/lib/tournament/scoring/mexicanoGenerator.ts`
- mode: Team Mexicano → `src/lib/tournament/scoring/teamMexicanoGenerator.ts`
- mode: Division → `src/lib/tournament/scoring/divisionGenerator.ts`, `src/lib/tournament/scoring/playoffGenerator.ts`
- mode: Winners Court → `src/lib/tournament/winnersCourt/winnersCourtCore.ts`
- mode: Bracket → `src/lib/tournament/bracket/bracketGeneration.ts`
- stat: leaderboard → `src/lib/tournament/scoring/playerStats.ts`
- tests: mode contracts → `src/lib/tournament/__tests__/gameModes.test.ts`

§V
V1: Standard Americano(8p,2c) → 7 rounds; ∀ round 8 active; ∀ player partners every other player once and faces every other player twice; all supported field sizes → equal total matches per player
Individual Americano optionally balances opposing team level sums (1–10, default 5). A full cycle preserves every partnership and equal game counts. Balancing is off by default. Live sharing omits skill ratings everywhere, including embedded players. Local organizer backups retain them.
Setup previews use available courts and the entered booking length. Fixed draws show full-event duration and matches per entrant; knockout results determine individual ranges. Dynamic rotations estimate how many complete rounds fit. With a shorter booking, individual Americano prioritizes an even number of appearances inside the booked rounds and keeps the complete fixture list. Mexicano estimates account for whole fixed pairs and identify a player who cannot rotate in. Setup and start share roster checks. A player without a possible partner blocks Mexicano. Bookings and optional minimum match goals are advisory. Fixed draws show the round by which everyone reaches the goal; elimination previews distinguish guaranteed games from advancement. The host QR encodes the public session URL anchored to Follow me.
Spectators can follow one entrant per session on their device. Show the current assignment or rest, the next known match, and the organizer’s standings order and visibility for the entire roster. A player can select their name without a PIN and report one result for their current match. The first valid report is saved even while the organizer is offline. The organizer can correct it and controls round completion.
V2: Team Americano(n teams) → complete team round robin; court shortage → split fixtures into additional rounds; each team plays n−1 matches
V3: Mexicano next round → fill courts with eligible entrants, preserve fixed pairs, rotate rest before matching by standings and history; `oneThree` strict maps 1&3 vs 2&4 per group
V4: Team Mexicano next round → fill courts with eligible entrants, preserve fixed pairs, rotate rest before matching by standings and history; `oneThree` maps 1v3 + 2v4; `optimal` respects `playedAgainst` repeats
V5: Division → intra-division complete round robin; court-limited fixtures may share a round across round-robin groups within a division; semifinals respect each division’s courts; a tie across the top-four cutoff requires the organizer to choose the remaining qualifiers; elimination matches require a winner
V6: Winners Court → advance only when all courts complete; rest rotates by appearances; court order among eligible players: winners → queue → losers; twist rotates partners; pools isolate play
V7: Bracket → distribute first-round byes; advance empty branches in saved draws; pending source match blocks downstream winner
V8: Shared stats → completed match records points, pointsLost, W/L/D, matchPoints, `playedWith`, `playedAgainst`, byes
V9: Tournament UI → `npm run check` passes; touch score controls ≥44px; score picker never reads nullable active selector
V10: Backend release image starts the tracked TypeScript API without env or persisted data in its build context; migration failures stop deployment; manual GitHub deployment backs up Postgres, preserves the existing Compose project, verifies public health, and restores the previous image on failure
V11: `api.padelcompanion.se` terminates TLS in the tracked shared Caddy stack and proxies `/api/*` to the healthy Padel Companion API container

V12: Social rounds → manual rest applies once; deferred Americano fixtures remain scheduled. Late entrants join dynamic social play or the active single Winners Court pool; division and bracket draws close at start.

§T
id|status|task|cites
T1|x|write game-mode docs under `docs/game-modes`|V1,V2,V3,V4,V5,V6,V7,V8
T2|x|add settings-matrix tests for game modes|V1,V2,V3,V4,V5,V6,V7,V8
T3|x|record `playedAgainst` in shared stats engine|V4,V8
T4|x|verify svelte engine reflects `playedAgainst`|V4,V8
T5|x|fix bracket auto-advance pending-source bug|V7
T6|x|verify svelte engine reflects bracket fix|V7
T7|x|run focused mode-contract tests|V1,V2,V3,V4,V5,V6,V7
T8|x|run full suite after SPEC rewrite|V1,V2,V3,V4,V5,V6,V7,V8
T9|x|run production build for svelte app|V1,V2,V3,V4,V5,V6,V7,V8
T10|x|run svelte check for tournament UI|V9
T11|x|repair the TypeScript backend image and make migration failures fatal|V10
T12|x|add manual backend deployment with backup, health verification, and rollback|V10
T13|x|add the public Padel Companion API route to shared Caddy|V11

§B
id|date|cause|fix
B1|2026-05-19|bracket auto-advanced bye-side team past pending source match|V7
B2|2026-07-06|score picker callback read nullable active selector; backdrop div broke a11y check|V9
B3|2026-07-20|backend Dockerfile still started deleted `backend/server.js` after the TypeScript migration|V10
B4|2026-07-20|`api.padelcompanion.se` pointed at Hetzner but was absent from the tracked Caddy configuration, so TLS and cloud sync failed|V11
B5|2026-07-20|backend Docker builds had no allowlisted context, so local env and persisted session files could enter the image|V10
B6|2026-07-20|the imported production release lacked an executable bit on its restore verifier, so direct script execution stopped deployment after backup|V10
B7|2026-07-20|Caddy's active upstream health interval briefly retained the replaced API as unhealthy, so a one-shot public check triggered rollback after the new container was healthy|V10,V11
B8|2026-07-28|header active-route comparison used a literal outside the generated route union|V9
B9|2026-07-28|bracket team-two score input called a removed helper after a partial UI refactor|V9
