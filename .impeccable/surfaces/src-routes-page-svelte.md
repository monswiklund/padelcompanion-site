---
version: 1
slug: 'src-routes-page-svelte'
primary_target: 'src/routes/+page.svelte'
related_targets: ['src/lib/components/landing/BroadcastScoreboard.svelte']
---

# Landing Surface Brief

## Scope and Mode

- Target: `src/routes/+page.svelte` with the shared header/footer and illustrative scoreboard.
- Mode: Persuade, with a continuation shortcut for returning organizers.

## Audience, Job, and Action

- Audience: Casual padel organizers running a social tournament.
- Job: Understand the free, no-account browser flow from lineup to rounds, scores and standings.
- Primary action: Create a tournament, or continue an unfinished local tournament in the same position.
- Resume choice prefers the last visited active format, then the most recently started active session. Completed events remain in history.
- Secondary action: Explore supported formats. The separate phone/watch app remains subordinate.

## Proof and Content

- The first viewport contains a labeled sample match, not live tournament proof: Friday with friends, Court 2, example teams and scores, round and scoring context.
- `/assets/matchday-court.webp` is AI-generated illustrative court imagery created during this redesign. Its source file is `static/assets/matchday-court.webp`; it does not document a real match or customer. The image is decorative with empty alt text; the figure and visible caption identify the illustrative example.
- Three steps explain settings, player entry and rounds. Four format links and the separate bracket link retain their destinations.
- The separate app region uses the existing App Store and Android support links; its watch score remains illustrative.
- Do not infer testimonials, usage metrics or real live claims from sample data.

## Direction and Memorable Moment

- Direction: The Courtside Scoreboard, aligned with `.impeccable/direction.md` and `DESIGN.md`.
- Warm white and navy frame a large Barlow Condensed headline, a court-blue action and a blue sample scoreboard. DM Sans carries copy and controls.
- The generated blue-court photograph leads into two aligned name-score rows. Ball yellow appears as a small labeled in-progress signal; white dividers separate opponents.
- The rest of the page uses a quiet workflow band, format links with blue top boundaries and a muted app region.

## Constraints and Responsive Behavior

- Shared regions align to the 78rem shell and equal clamped gutters.
- At 768px the hero becomes a 0.88fr/1.12fr grid; phones stack copy, actions and preview in DOM order. The hero headline uses a tight 0.87 line height.
- Workflow and section introductions gain columns at 768px. Format links use two columns at 640px and four at 1024px.
- Keep long resumed tournament names inside the action without losing the arrow or overflowing the document.
- Preserve factual claims, destinations, keyboard focus, dark-theme semantics and reduced-motion behavior.

## Evidence

- Extracted from `src/routes/+page.svelte`, `src/lib/components/landing/BroadcastScoreboard.svelte`, `src/lib/components/Header.svelte` and `src/routes/layout.css`.
- Visual readback from this implementation turn: `/tmp/pc-desktop.png` and `/tmp/pc-mobile.png`. These are local snapshots, not production acceptance evidence.
