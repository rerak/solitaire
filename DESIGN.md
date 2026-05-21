---
version: alpha
name: Modena-Cupertino
description: A hybrid design language that fuses Apple's museum-grade restraint with Ferrari's cinematic luxury. The canvas is Ferrari's warm near-black (#181818), holding Apple-quiet SF Pro Display headlines and a single, scarce Rosso Corsa (#da291c) for primary action. Secondary interactivity uses Apple Sky-Link Blue (#2997ff). Playing surfaces (cards, panels) borrow Apple's white-canvas + single soft product-shadow vocabulary; CTAs borrow Ferrari's sharp 0px corners and uppercase tracked labels. The result is a quiet, ritualistic luxury surface — a museum gallery parked inside a Ferrari workshop.

colors:
  primary: "#da291c"
  primary-active: "#b01e0a"
  primary-focus: "#f04438"
  accent: "#2997ff"
  accent-on-light: "#0066cc"
  canvas: "#181818"
  canvas-elevated: "#1f1f21"
  canvas-card: "#ffffff"
  canvas-parchment: "#f5f5f7"
  ink: "#1d1d1f"
  ink-on-dark: "#ffffff"
  body-muted: "#969696"
  body-muted-soft: "#cccccc"
  hairline: "#303030"
  hairline-on-light: "#e0e0e0"
  card-red: "#da291c"
  card-black: "#1d1d1f"
  on-primary: "#ffffff"
  on-dark: "#ffffff"
  on-light: "#1d1d1f"

typography:
  display-hero:
    fontFamily: "'SF Pro Display', system-ui, -apple-system, sans-serif"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.5px
  display-md:
    fontFamily: "'SF Pro Display', system-ui, -apple-system, sans-serif"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.4px
  body:
    fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.47
    letterSpacing: -0.2px
  body-strong:
    fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.24
    letterSpacing: -0.2px
  caption:
    fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: -0.12px
  button-cta:
    fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 1.0
    letterSpacing: 1.4px
    textTransform: uppercase
  button-secondary:
    fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.0
    letterSpacing: 0
  badge-label:
    fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif"
    fontSize: 10px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 1.1px
    textTransform: uppercase
  card-rank:
    fontFamily: "'SF Pro Display', system-ui, -apple-system, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.0
    letterSpacing: -0.3px

rounded:
  none: 0px
  xs: 2px
  sm: 6px
  md: 10px
  pill: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  hero: 80px

shadows:
  card: "rgba(0, 0, 0, 0.22) 3px 5px 30px 0"
  card-resting: "rgba(0, 0, 0, 0.35) 2px 4px 12px 0"
---

## Overview

**Modena × Cupertino** is a deliberate fusion of two luxury design vocabularies — Apple's photography-first museum restraint and Ferrari's cinematic-editorial automotive precision — applied to a quiet single-player game surface.

From **Apple** we take: the obsession with negative space, SF Pro Display headlines with tight tracking, a single soft product-shadow used exclusively to give physical weight to "objects" resting on a surface (here: playing cards), the rule that chrome must recede so content can speak, and the secondary-action vocabulary of a quiet blue.

From **Ferrari** we take: the warm near-black `{colors.canvas}` (#181818) — never pure black, slightly warm — as the dominant page surface; the scarce, almost ceremonial use of Rosso Corsa `{colors.primary}` (#da291c) reserved for the single most important action; the sharp 0-pixel CTA grammar with uppercase tracked labels; and the rejection of decorative gradients and shadow tiers.

The hybrid expresses itself like this: the **page** is Ferrari (near-black canvas, Rosso CTAs, uppercase nav). The **playing cards** are Apple (white-canvas objects with the single product-shadow, SF Pro rank-glyphs, no decorative chrome). The **interactive vocabulary** is split: primary action = Ferrari sharp red rect; secondary = Apple-quiet outline rect (sharing the same sharp 0px grammar to keep the system coherent). The **win state** triggers a Ferrari "livery-band" — a full Rosso Corsa overlay panel — celebrating the moment with brand voltage.

**Key Characteristics:**
- Warm near-black canvas (Ferrari) holding white-canvas playing cards (Apple).
- Single accent: Rosso Corsa, reserved for primary action and victory state.
- Secondary interactivity: Apple Sky-Link Blue (#2997ff) on dark — used sparingly for inline hints.
- Sharp 0px CTAs with uppercase tracked labels (Ferrari) — never pills, never rounded.
- Playing cards carry the system product-shadow as their only elevation.
- SF Pro Display + SF Pro Text everywhere; weight 500 deliberately absent in the primary ladder (Apple rule: 400 / 600 / 700).
- Hairline borders for empty pile slots — no fills, no labels except a quiet uppercase caption.

## Colors

### Brand & Accent
- **Rosso Corsa** (`{colors.primary}` — #da291c): Primary CTA fill; the win-state livery overlay. Used scarcely — at most one Rosso element on screen at any given time.
- **Rosso Active** (`{colors.primary-active}` — #b01e0a): Press state.
- **Rosso Focus** (`{colors.primary-focus}` — #f04438): Keyboard focus ring.
- **Sky-Link Blue** (`{colors.accent}` — #2997ff): Inline link / hint copy on dark canvas. Apple's dark-tile blue. Optional — only when an inline call-out is needed.

### Surface
- **Canvas** (`{colors.canvas}` — #181818): The page floor. Ferrari near-black, warmer than pure black.
- **Canvas Elevated** (`{colors.canvas-elevated}` — #1f1f21): Card back fill, slightly raised panels.
- **Canvas Card** (`{colors.canvas-card}` — #ffffff): The face of every playing card. Pure Apple white.
- **Canvas Parchment** (`{colors.canvas-parchment}` — #f5f5f7): Reserved for a future "light mode". Not used in default surface.

### Text
- **Ink-on-Dark** (`{colors.ink-on-dark}` — #ffffff): All headlines and primary text on canvas.
- **Ink** (`{colors.ink}` — #1d1d1f): Black suit pips and rank glyphs on white card faces.
- **Body Muted** (`{colors.body-muted}` — #969696): Captions on canvas.
- **Body Muted Soft** (`{colors.body-muted-soft}` — #cccccc): Disabled / deemphasized labels.

### Hairlines
- **Hairline** (`{colors.hairline}` — #303030): 1px borders on empty pile slots and on the secondary button.

### Card Suit Color
- **Card Red** (`{colors.card-red}` — #da291c): Hearts / diamonds. Same hex as Rosso Corsa — the suit red carries the brand voltage and gives every red card a faint Ferrari association. Intentional reuse.
- **Card Black** (`{colors.card-black}` — #1d1d1f): Spades / clubs.

## Typography

Single font stack: **SF Pro Display** for display sizes ≥ 24px, **SF Pro Text** for body and UI ≤ 17px. Fallback: `system-ui, -apple-system, sans-serif`.

| Token | Size | Weight | Tracking | Use |
|---|---|---|---|---|
| `{typography.display-hero}` | 40 | 600 | -0.5px | Page title |
| `{typography.display-md}` | 28 | 600 | -0.4px | Win-state headline |
| `{typography.body}` | 15 | 400 | -0.2px | Default body |
| `{typography.body-strong}` | 15 | 600 | -0.2px | Inline emphasis |
| `{typography.caption}` | 12 | 400 | -0.12px | Footer hint line |
| `{typography.button-cta}` | 12 | 700 | 1.4px (UPPER) | Primary / secondary action labels |
| `{typography.badge-label}` | 10 | 600 | 1.1px (UPPER) | Pile labels |
| `{typography.card-rank}` | 16 | 600 | -0.3px | Card rank glyphs |

### Principles
- **Display tracking is negative.** Apple-tight.
- **CTA labels are uppercase + 1.4px tracking.** Ferrari-precise.
- **Weight 500 is deliberately absent** in the primary ladder.

## Shapes

| Token | Value | Use |
|---|---|---|
| `{rounded.none}` | 0px | Buttons, win-livery overlay — Ferrari signature |
| `{rounded.sm}` | 6px | Playing cards, pile slots — the only rounded geometry in the system |

CTAs are sharp 0px (Ferrari). Cards are 6px — automotive-precise but still legible as a physical object. Pile slots match card radius so empty slots read as card-shaped voids.

## Spacing

8px base. Tokens: `{spacing.xxs}` 4 · `{spacing.xs}` 8 · `{spacing.sm}` 12 · `{spacing.md}` 16 · `{spacing.lg}` 24 · `{spacing.xl}` 32 · `{spacing.xxl}` 48 · `{spacing.hero}` 80.

## Elevation & Depth

Two-tier only:

| Level | Treatment | Use |
|---|---|---|
| Flat | No shadow, no border | Page canvas |
| Pile-slot hairline | 1px solid `{colors.hairline}` | Empty stock / waste / foundation / tableau placeholders |
| Card-resting shadow | `{shadows.card-resting}` (`rgba(0,0,0,0.35) 2px 4px 12px 0`) | Every playing card |

The card-resting shadow is the Apple product-shadow re-tuned for the smaller card surface — keeping the brand grammar (one shadow, applied to "objects on a surface") but scaled appropriately. No second elevation tier exists.

## Components

### `button-primary` — "New game"
The single Rosso CTA on screen. Background `{colors.primary}`, text `{colors.on-primary}`, typography `{typography.button-cta}` (12 / 700 / 1.4px UPPERCASE), sharp `{rounded.none}` corners, padding 12px × 24px, height 40px. Active: bg → `{colors.primary-active}`, `transform: scale(0.97)`. Focus: 2px solid `{colors.primary-focus}` outline at 3px offset.

### `button-secondary` — "Undo"
Ghost-rect counterpart. Transparent background, text `{colors.ink-on-dark}`, 1px solid `{colors.hairline}` border, same sharp grammar, same height. Disabled: text drops to `{colors.body-muted-soft}` and border to `{colors.hairline}` at 50% alpha.

### `playing-card`
Background `{colors.canvas-card}`, text `{colors.card-black}` or `{colors.card-red}` per suit, rounded `{rounded.sm}` (6px), shadow `{shadows.card-resting}`, dimensions 80 × 112px. Top-left rank+suit cluster in `{typography.card-rank}` plus a centered large suit glyph. Bottom-right mirrors the top-left, rotated 180°. No border.

### `playing-card-back`
Background `{colors.canvas-elevated}` with a subtle Rosso Corsa diagonal pattern — a thin 1px Rosso line every 12px at low opacity, evoking Ferrari livery without shouting. Rounded `{rounded.sm}`. Shadow `{shadows.card-resting}`.

### `pile-slot`
Empty placeholder. Transparent fill, 1px solid `{colors.hairline}` border, rounded `{rounded.sm}`, dimensions 80 × 112px. Inside, a single `{typography.badge-label}` caption ("A", "↻") in `{colors.body-muted}` at low alpha — visible but receding.

### `win-livery`
Full-bleed overlay on win. Background `{colors.primary}` at 92% opacity over a dark backdrop blur. Centered stack: "VICTORY" in `{typography.display-md}` UPPERCASE white → a single ghost button ("Play again") inverted against the red. `{rounded.none}`, padding 32 × 48.

## Do's and Don'ts

### Do
- Keep the page on `{colors.canvas}` (#181818) — never pure black, never gradient.
- Reserve `{colors.primary}` for exactly two roles: the "New game" CTA and the win-state livery.
- Use sharp `{rounded.none}` on every button. Use `{rounded.sm}` only on cards and pile slots.
- Set CTA labels in `{typography.button-cta}` — UPPERCASE 1.4px tracking. Never lowercase a CTA label.
- Apply `{shadows.card-resting}` to every card. No other element gets a shadow.
- Let pile slots be hairlines, not fills.

### Don't
- Don't add a third accent color.
- Don't round CTAs.
- Don't bold display copy beyond 600.
- Don't add gradients, decorative borders, or shadow tiers.
- Don't use Apple Action Blue (#0066cc) on the dark canvas — use `{colors.accent}` (#2997ff) instead.

## Iteration Guide

1. **Page = Ferrari, cards = Apple.** Every decision picks one of the two donor vocabularies.
2. **One Rosso element on screen at a time.** Primary CTA visible → no win-livery, and vice versa.
3. **The card-resting shadow is sacred.** No hover shadows, no drag shadows, no extra tiers.
4. **Display = SF Pro Display 600 tight. CTA = SF Pro Text 700 UPPER 1.4px. Body = SF Pro Text 400.**
5. **Empty slots stay hairline.**
