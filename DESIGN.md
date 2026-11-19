---
name: Padel Companion
description: A clear courtside companion for organizing and following a padel matchday.
colors:
  primary: "#153d9c"
  primary-foreground: "#ffffff"
  accent-ink: "#163e97"
  accent-dark: "#0c2b76"
  accent-light: "#e3eafa"
  court-blue: "#10368b"
  court-white: "#f8f9ff"
  ball: "#def54a"
  ball-ink: "#18243a"
  background: "#f8f7f2"
  foreground: "#142441"
  card: "#fffefa"
  muted: "#eeeee9"
  muted-foreground: "#536072"
  border: "#c8ced5"
  ring: "#2058ca"
  mint: "#e4ebf8"
  lavender: "#e8ecf2"
  peach: "#f1eee4"
  success: "#246343"
  destructive: "#a62c38"
  warning: "#f6e4b5"
  warning-foreground: "#533e12"
  warning-ink: "#715109"
  dark-background: "#101a29"
  dark-foreground: "#f1f3f8"
  dark-card: "#182537"
  dark-primary: "#a8c4ff"
  dark-primary-foreground: "#10254a"
  dark-border: "#435267"
  dark-ring: "#bad1ff"
typography:
  display:
    fontFamily: "Barlow Condensed, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(4rem, 8.8vw, 8rem)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Barlow Condensed, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.4rem, 4vw, 3.7rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.04em"
  body:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
  label:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.5
  score:
    fontFamily: "Barlow Condensed, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1
rounded:
  control: "0.4rem"
  match: "0.45rem"
  scoreboard: "0.55rem"
  panel: "1rem"
  pill: "999px"
spacing:
  page-gutter: "clamp(1rem, 4vw, 3.5rem)"
  section: "clamp(3rem, 6vw, 5.5rem)"
  panel: "clamp(1rem, 3vw, 2rem)"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.control}"
    padding: "0.625rem 1rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-dark}"
    textColor: "{colors.primary-foreground}"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "0.625rem 1rem"
  input-default:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "0.625rem 0.875rem"
  input-score:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    typography: "{typography.score}"
    rounded: "{rounded.control}"
    size: "3rem"
  panel:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.panel}"
---

# Design System: Padel Companion

## Overview

**Creative North Star: "The Courtside Scoreboard"**

Padel Companion takes its visual cues from a courtside scoreboard. Warm white gives names, court assignments and instructions room to breathe; court blue carries decisive actions and the sample scoreboard. Restrained ball yellow marks play or a result still needed, always beside a readable label.

Barlow Condensed gives headings and scores their sporting proportions, while DM Sans keeps controls and player names easy to read. Flat opaque surfaces, precise dividers and aligned team-score rows support quick use from the sideline. The retained dark theme uses the same semantic hierarchy with navy surfaces and pale blue actions.

**Key Characteristics:**

- Warm white canvas, navy ink, court blue actions and restrained ball yellow signals.
- Barlow Condensed headings and tabular scores paired with DM Sans controls and names.
- Shared centered shell and equal inline gutters across header, navigation, content and footer.
- Names and scores aligned in two team rows, with court and result status above.
- Flat opaque surfaces, visible boundaries and short state transitions.

## Colors

### Primary

Court blue identifies primary actions; its deeper hover and ink roles keep action text readable. The dedicated court-blue/court-white pair gives the illustrative scoreboard and court mark a consistent identity across themes.

### Secondary

Ball yellow is a small, high-visibility signal for in-progress or awaiting-result labels. Pair it with ball ink. Supporting blue, gray-blue and warm neutral fills retain the legacy token names mint, lavender and peach; their names do not prescribe a pastel identity.

### Neutral

Warm white is the page canvas, near-white is the working surface, navy is primary ink, and muted ink carries supporting information. Borders visibly divide rows and define inputs. Success, warning and destructive colors retain their semantic roles. Focus uses the ring token.

The dark-prefixed frontmatter values record the main dark-theme overrides. Runtime components use the existing semantic CSS variables, which switch with `data-theme`; do not scatter light-theme literals through shared components. The court illustration and scoreboard retain their dedicated colors.

**The Signal Rule.** Use ball yellow for a labeled play or result signal, never as the default action or a team-versus-team divider.

## Typography

**Display Font:** Locally served Barlow Condensed Bold with system sans-serif fallbacks.
**Body Font:** Locally served DM Sans with system sans-serif fallbacks.

Display and section sizes are defined in the frontmatter. The home hero tightens the display line height to 0.87 and uses uppercase; its emphasized word uses accent ink. Section headings stay more open. Labels and explanatory copy use DM Sans in natural case. Shared editable scores use Barlow Condensed with tabular figures; live match rows enlarge them to 2em. Body input text stays at least 1rem.

**The Name and Score Rule.** Keep each score beside its team; preserve player-entered case and let long names wrap. Use tabular figures for numeric alignment.

## Layout

The shared page shell has a maximum width of 78rem, centered with the clamped page gutter. Header, main content, navigation and footer share those edges. Section spacing and panel padding are fluid as recorded in the frontmatter. The fixed header is 4.5rem high.

The home hero stacks copy before its example on phones. At 768px it becomes an asymmetric 0.88fr/1.12fr grid. Section introductions and the three-step workflow also gain columns at that breakpoint. Format links progress from one to two columns at 640px and four at 1024px.

Live courts use one match column below 640px. Each card presents the court and status, followed by two team-score rows. Names can wrap while the numeric control keeps its width. Navigation and ordinary controls wrap or stack; the tournament tree and wide schedule matrix may use contained horizontal scrolling. Setup remains a centered working area inside the shared shell.

**The Shared Edge Rule.** Shared shell regions keep the same centered maximum width and equal inline gutters.

## Elevation & Depth

Depth comes mainly from opaque tonal surfaces, visible borders and row dividers. Ordinary buttons and panels have no ambient glow or glass treatment. A compact menu may use the existing shadow (`0 8px 24px color-mix(in srgb, var(--foreground) 12%, transparent)`); a few retained working controls use a small shadow. The local-storage notice is an in-flow bordered surface.

Control state changes use 150–180ms color and border transitions. Shared entrances use a short 220ms fade with 4px movement; local tournament transitions may use short fades. Reduced-motion styling removes nonessential movement and smooth scrolling.

## Shapes

Working controls have small corners; live match cards and the illustrative scoreboard use similarly restrained corners. General panels retain softer 1rem corners. Small state chips may be pill-shaped, while the sample board's signal labels are compact rectangles. The companion-app watch illustration keeps its distinctive larger radius. Match cards use a narrow court-blue top boundary and neutral internal dividers.

## Components

- **Primary and secondary actions:** A solid court-blue primary action and an opaque bordered secondary action, with visible hover and keyboard focus. Shared controls have a 3rem minimum height; navigation and compact targets retain at least 44px.
- **Text and score fields:** Opaque bordered fields with semantic text, a visible focus ring and sufficiently large editable text. Score fields align beside their team and support direct numeric entry.
- **Navigation:** Natural-case DM Sans labels with a quiet blue-tinted current state. Desktop navigation becomes an explicit mobile menu below 768px; the extra header action appears at 1024px.
- **Court match sheet:** Court and result status above two name-score rows. Awaiting-result state uses a yellow label; entered results use readable text. Keep the next incomplete result link visible before the cards and retain the finish-round action.
- **Illustrative scoreboard:** A generated court image above a blue sample scoreboard, with labeled example data, neutral white row dividers and prominent scores. It demonstrates the product without claiming a real live event.
- **Home action:** Offer creation to new organizers; when local unfinished tournament data exists, offer continuation in the same position. Prefer the last visited active format, then the most recently started active session. Completed tournaments belong in history.
- **Other tournament surfaces:** Preserve the bracket tree and Winners Court winner selection. Shared sessions keep the organizer's team-score order, stay read-only for spectators and retain the explicit editable-copy action. Presentation changes do not alter pairing, timer, sharing or history rules.

## Do's and Don'ts

### Do:

- **Do** align shared surfaces to the centered page shell and keep equal inline gutters.
- **Do** use semantic foreground and state colors in both themes.
- **Do** keep each team name beside its score, with a neutral divider between opponents.
- **Do** label sample matches, generated imagery and watch previews as illustrative.
- **Do** preserve readable labels, visible keyboard focus and reduced-motion operation.

### Don't:

- **Don't** treat legacy mint, lavender and peach token names as the visual direction; they now resolve to quiet supporting tints.
- **Don't** use ball yellow for ordinary buttons or every selected state.
- **Don't** add translucent glass, ambient glows or decorative motion to ordinary working surfaces.
- **Don't** force core navigation or setup controls to scroll horizontally.
- **Don't** present sample scores or generated imagery as evidence of a real event.
