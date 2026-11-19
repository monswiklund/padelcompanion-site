# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary users are casual padel organizers running social tournaments. They need to set up an event quickly, coordinate players and courts, enter results, and keep everyone aware of the schedule and standings without requiring participants to create accounts.

The website also introduces organizers and players to the separate Padel Companion mobile experience. The iPhone app has a public App Store destination; Android availability is currently presented as beta access rather than an unverified public store listing.

## Product Purpose

Padel Companion helps casual organizers create and run padel tournaments from a browser. Success means an organizer can move from a player list to a usable schedule, record results throughout the event, and share the live tournament state with participants with minimal setup.

A secondary goal of the website is to convert relevant visitors into mobile app users. The companion app tracks matches from a watch during play, syncs them to the phone, keeps personal statistics, and lets users compete with friends.

## Positioning

The web product combines a free, no-account tournament engine with live shareable sessions. It covers the organizer's workflow from schedule generation through scoring and standings while connecting the browser-run event to the separate phone and watch companion experience.

## Operating Context

Organizers use the web app around live padel events, often from a phone or laptop near the courts. They add players or teams, choose a format and scoring method, assign the available courts, generate the schedule, record results, and monitor standings as rounds progress. Participants can follow a shared session using a live code.

The web app supports local tournament history and tournament data import, export, printing, and sharing.

## Capabilities and Constraints

- Tournament formats include Americano, Team Americano, Mexicano, Team Mexicano, Division, Winners Court, and Bracket.
- Round-based formats support total-points, race-to-a-target, and timed scoring.
- Organizers can configure courts, player or team lists, pairings, tournament identity, and format-specific rules.
- Tournament state can be saved locally and shared through live session codes backed by the tournament sync API, with a local fallback.
- The browser tournament engine is free and does not require an account.
- The mobile apps are a separate product experience; this repository and product record cover the web experience.

## Brand Commitments

The product name is **Padel Companion**. The website must present the browser tournament engine as useful on its own while making the relationship to the separate iOS, Android, phone, and watch companion experience clear.

Existing brand assets include:

- `static/assets/app-icon.jpeg`
- `static/assets/court-bg.svg`
- `src/lib/assets/favicon.svg`

## Evidence on Hand

- The working tournament engine, live-session flow, history, and marketing experience in `src/routes` and `src/lib/tournament`.
- Game-mode behavior and rules documented in `docs/game-modes`.
- Tournament behavior contracts and technical constraints recorded in `SPEC.md`.
- A public iOS App Store destination linked from the landing page.
- No verified public Android store destination is currently available; Android interest is routed through support.
- Product support, privacy, and terms content in `src/routes/support`, `src/routes/privacy`, and `src/routes/terms`.
- No customer testimonials, customer logos, usage benchmarks, awards, or other third-party proof are currently present in the repository; future work must not fabricate them.

## Product Principles

1. Get a casual organizer from player list to playable schedule with minimal setup.
2. Keep the live event understandable for both the organizer and participating players.
3. Make supported padel formats and scoring behavior trustworthy and predictable.
4. Preserve the usefulness of the free browser engine without requiring an account.
5. Introduce the mobile and watch companion naturally where it extends match tracking, personal statistics, and friendly competition.
