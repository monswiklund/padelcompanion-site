---
version: 1
slug: 'src-routes-tournament-generator-page-svelte'
primary_target: 'src/routes/tournament/generator/+page.svelte'
related_targets:
  [
    'src/routes/tournament/division/+page.svelte',
    'src/routes/tournament/winners-court/+page.svelte',
    'src/routes/tournament/bracket/+page.svelte',
    'src/routes/tournament/history/+page.svelte',
    'src/routes/tournament/session/[code]/+page.svelte'
  ]
---

# Tournament Engine Surface Brief

## Scope and Mode

- Primary target: `src/routes/tournament/generator/+page.svelte`.
- Mode: Operate.
- Related surfaces: Division, Winners Court, Bracket, History, shared session view and tournament components.

## Audience, Job, and Task

- Audience: An organizer using a phone or laptop beside the courts.
- Task: Configure a tournament, add players or teams, generate rounds, enter scores and follow standings.
- Court, team identity, result state and the next action must remain readable during repeated courtside use.

## Information and States

- Preserve identity, format, player count/readiness, courts, scoring, current round, results, standings, saved state and synchronization.
- Keep empty setup, ready state, incomplete results, completed event, local fallback, sync errors and shared-session behavior distinct.
- Shared spectators keep the organizer's team-score order, read-only scores and an explicit editable-copy action.

## Direction and Memorable Moment

- Direction: The Courtside Scoreboard adapted to a practical working sheet.
- Warm white/theme-adjusted surfaces, navy ink, court-blue actions and a restrained yellow awaiting-result label. DM Sans carries names and controls; Barlow Condensed carries court headings and large tabular scores.
- Setup remains centered inside the shared 78rem shell. Heading, steps, form and actions share aligned edges; the current setup step uses the primary color.
- Live match cards have a narrow blue top edge, court and result status above, then two rows with each team's names directly beside its score field. Opponents are separated by a neutral divider.
- The next-result strip leads to the next incomplete court or the finish action. The round-based generator also exposes a tap-to-pick score list alongside direct numeric entry.
- Bracket retains its tournament tree. Winners Court retains selectable teams and a visible chosen winner.

## Constraints

- Preserve pairing, scoring, timer, route, sharing and history behavior while changing presentation.
- Navigation and compact controls retain at least 44px targets; shared primary controls and setup steps use at least 48px. Editable body text stays at least 16px.
- Match cards use one column below 640px. Names wrap in their original case; fixed-width scores stay aligned. Core navigation and setup controls wrap or stack without document overflow; bracket trees and wide schedule matrices retain contained horizontal scrolling.
- Keep result-entry and spectator roles explicit. Completed events persist locally and synchronize; new events and editable shared copies retain separate sharing identities.
- Shared components use semantic theme variables. The retained dark theme switches to navy surfaces and pale blue actions.
- Visible focus and short state transitions preserve orientation; reduced-motion styling suppresses nonessential movement.

## Evidence

- Extracted from shared tournament components, `src/lib/components/tournament/Schedule.svelte` and `src/routes/layout.css`.
- Visual readback from this implementation turn: `/tmp/pc-live.png`, showing mobile courts, a next-result link, entered and awaiting-result states, aligned name-score rows and the finish-round action. This is local visual evidence, not production or full behavioral acceptance.
