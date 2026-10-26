# Design System

Decisions from the owner: **deep navy with a teal accent (finance feel)**, **follows the device
theme, default dark**, **balanced clean dashboard** density, Persian RTL. And one hard rule:

> **The UI must absolutely not feel AI-generated.** It should look like a calm, precise analyst
> tool made by a person with a point of view, not like a template. See "Anti-AI checklist" below;
> run it before finishing any UI work.

## What it should feel like

A quiet instrument for reading numbers. Data first, chrome second. Hierarchy comes from type size,
weight, spacing and alignment, not from decoration. The **price chart and the numeric tables are the
memorable thing**; everything around them stays disciplined and plain.

## Color tokens

Dark is the base (used when the device has no preference). Light overrides via
`prefers-color-scheme: light`. Hex values are a starting point; **verify contrast (WCAG AA, 4.5:1 for
text)** with a checker and adjust.

| Token              | Dark      | Light     | Use                                       |
| ------------------ | --------- | --------- | ----------------------------------------- |
| `--bg`             | `#0E1620` | `#F3F5F8` | page background (cool, not cream)         |
| `--surface`        | `#141F2C` | `#FFFFFF` | panels, tables                            |
| `--surface-raised` | `#1B2A3A` | `#EAEFF4` | hover rows, menus, skeleton base          |
| `--border`         | `#263648` | `#D5DDE6` | dividers, outlines                        |
| `--text`           | `#E6ECF2` | `#142130` | primary text                              |
| `--text-muted`     | `#93A3B5` | `#556577` | secondary text, axis labels               |
| `--accent`         | `#2FA89A` | `#0E7C74` | links, primary buttons, focus, active nav |
| `--accent-strong`  | `#46C2B3` | `#0A5F59` | hover/pressed                             |
| `--on-accent`      | `#0E1620` | `#FFFFFF` | text on accent fills                      |
| `--up`             | `#5DB46A` | `#2E8B45` | price rise (configurable, see below)      |
| `--down`           | `#E5604D` | `#C9402D` | price fall                                |
| `--warn`           | `#D9A441` | `#9A6A12` | MISMATCH, caution                         |
| `--danger`         | `#E5604D` | `#C9402D` | MISSING_RAW, PARSE_ERROR, errors          |
| `--chart-2`        | `#7A93AD` | `#5F7893` | second chart series                       |
| `--chart-3`        | `#D9A441` | `#9A6A12` | third chart series                        |

Rules:

- The teal is **muted and desaturated** on purpose: no neon glow. It is used sparingly: links, the
  one primary action per view, focus ring, active nav, the main chart series.
- **Up/down colors** are separate from the accent so rises are never confused with "brand". Use the
  convention shown by TSETMC/the course (**confirm**: green up, red down is assumed); keep it a token
  so it can be flipped in one place. Always pair color with a sign or arrow (`+`, `−`, `▲`, `▼`) so it
  works without color.
- Quality statuses use text + icon + color: OK (`--up` tone), MISMATCH (`--warn`),
  MISSING_RAW / PARSE_ERROR (`--danger`), NO_DAILY (muted).
- Elevation = surface tone steps and 1 px borders. **No drop shadows in dark mode.** In light mode a
  very light shadow only on floating layers (menus, drawers, dialogs).

Theme implementation (no JS, no flash): dark tokens on `:root`, light tokens inside
`@media (prefers-color-scheme: light) { :root { … } }`, plus
`<meta name="color-scheme" content="dark light">` and `color-scheme: dark light` in CSS. No manual
toggle in v1.

## Typography

- **One family: Vazirmatn** (self-hosted), weights 400, 500, 700. No second family, no monospace for
  labels.
- Scale (px / line-height): 12/18 (axis, captions), 14/22 (table cells, secondary), 16/26 (body),
  20/28 (section headings), 24/32 (page title), 32/40 (rare, key figure). Persian text needs generous
  line height; keep body ≥ 16 px.
- Lines of running text stay under ~70 characters.
- **Numbers**: use `font-variant-numeric: tabular-nums` and check that Vazirmatn's digits actually
  align in tables with Persian digits; if they do not, use a tabular-figure font for table numerals
  only. Thousands separators via `Intl.NumberFormat('fa-IR')`.
- Weight, size and spacing create hierarchy. No gradient text, no single highlighted word in a
  heading, no tracked-out small labels above headings.

## Spacing, radius, layout

- 4 px base unit; common steps 4, 8, 12, 16, 24, 32, 48.
- **Radius has hierarchy**, not one value everywhere: 4 px (badges, chips), 6 px (buttons, inputs),
  8 px (panels, dialogs, drawers). Tables inside panels are square-edged.
- Page container: max width 1440 px, side padding 16 px (mobile) / 24 px (tablet) / 32 px (desktop).
- Panel padding 16 px on mobile, 20–24 px on desktop. Table row height 40 px desktop, ≥ 44 px on
  touch screens. Balanced density: comfortable but not airy.
- Not everything is a card. Group with a panel **only when grouping helps**; otherwise let sections
  sit on the page separated by space or a single divider line.
- Alignment: content is start-aligned (right in RTL). Centered text only in empty/error states.

Wireframes (RTL, desktop; nav on the right):

```
Overview
┌───────────────────────────────────────────────────────────────┐
│ top bar:  app name        Instruments  Chain  Quality  Crawl  │
├───────────────────────────────────────────────────────────────┤
│ Page title                                                    │
│ ─────────────────────────────────────────────────────────── │
│ key figures (4–5 real metrics, plain, with units)             │
│ ─────────────────────────────────────────────────────────── │
│ Coverage by underlying (bar chart)  │  Status breakdown       │
│ ─────────────────────────────────────────────────────────── │
│ Worst gaps (table, links to contracts)                        │
└───────────────────────────────────────────────────────────────┘

Contract page
┌───────────────────────────────────────────────────────────────┐
│ symbol (large), then underlying, type, strike, expiry (header) │
│ day selector            timeframe: M1 M5 M15 H1               │
│ ┌───────────────────────────────────────────────────────────┐ │
│ │                    price chart (hero)                     │ │
│ └───────────────────────────────────────────────────────────┘ │
│ tick table (day)            │ daily bars / quality of the day │
└───────────────────────────────────────────────────────────────┘
```

On mobile, everything stacks in one column; filters move to a drawer; tables reduce columns (see
`08-frontend.md`).

## Components

- **Buttons**: primary (solid accent, `--on-accent` text; one per view), secondary (1 px border,
  text color), ghost (text only). Height 36 px desktop, 44 px touch.
- **Inputs/selects**: 1 px `--border`, `--surface` fill, accent focus ring.
- **Focus ring**: 2 px `--accent` with 2 px offset on every interactive element, always visible on
  keyboard focus. Do not leave the framework's default blue ring.
- **Tables**: sticky header, no zebra stripes, hover row `--surface-raised`, numeric columns
  start-aligned with tabular figures, 1 px bottom borders.
- **Badges**: only for quality status and call/put type; 4 px radius; text always present.
- **Tabs/segmented control**: timeframe and day-range switchers; selected = accent underline or fill.
- **Drawer/sheet** (mobile filters, nav): slides in on user action, 200 ms.
- **Icons**: one set (Lucide), one stroke width, 16/20 px, used only where an icon carries meaning
  (sort direction, status, menu). No decorative icons.
- **Skeletons**: base `--surface-raised`, a slow subtle shimmer, static under
  `prefers-reduced-motion`; shapes match the final layout (see `08-frontend.md`).
- If a headless library is used for drawer/dialog/select (e.g. Radix), style it entirely with these
  tokens; **never ship a component library's stock look**.

## Charts

- Thin lines (1.5 px), light grid using `--border` at low opacity, axis labels `--text-muted` 12 px.
- Candles: `--up` / `--down` with the same color for wick and body; volume bars muted (about 40%
  opacity) under the price pane. Tick/step line: `--accent`.
- No gradient area fills, no glow, no 3D, no animated entrance, no rounded bar caps. Tooltip is a
  small `--surface-raised` panel with exact values in Persian digits and Tehran time.
- Charts are LTR internally (time runs left to right) inside RTL pages.
- Show gaps honestly: no smoothing across hours with no trades.

## Motion

- Only motion that answers a user action: drawer open/close, tab switch, menu open (120–200 ms,
  ease-out) and the skeleton shimmer.
- No fade-and-slide-up on sections, no hover lift on cards, no page-load choreography, no animated
  counters.
- Respect `prefers-reduced-motion`.

## Voice and copy (Persian)

Plain, specific, sentence-level Persian. Name things the way the user thinks of them (contract,
tick, premium, expiry). Active voice; one job per element. Errors say what happened and what to do,
without apology or jokes; empty states explain why and offer the next action.

| Situation       | Example copy                                     |
| --------------- | ------------------------------------------------ |
| Load error      | «بارگذاری داده‌ها ناموفق بود. دوباره تلاش کنید.» |
| Retry button    | «تلاش دوباره»                                    |
| Empty day       | «برای این روز تیکی ثبت نشده است.»                |
| Not crawled yet | «داده‌ی خام این روز هنوز دریافت نشده است.»       |
| Filter actions  | «اعمال فیلتر» / «پاک کردن فیلترها»               |

All strings live in `src/lib/fa.ts`. Keep the same word for the same thing everywhere.

## Anti-AI checklist (run before finishing any UI work)

The owner's hard requirement is that it does **not** look or sound AI-generated. These are the
common tells; none of them may appear:

1. **No decorative gradients**: not on backgrounds, buttons, borders, text or chart areas. No
   purple/indigo-to-pink anything. No glow or neon.
2. **No glassmorphism** (blurred translucent panels) and no heavy shadows.
3. **No identical rounded-card grid** with the same soft shadow on everything. Radius and elevation
   follow the hierarchy above; many sections are not cards.
4. **No hero banner or marketing block.** The first screen opens with the data.
5. **No emoji and no sparkle icons**, in UI or copy. No decorative icon next to every heading.
6. **No template chrome**: no tracked-out uppercase eyebrow labels, no `01 / 02 / 03` numbering unless
   the content really is a sequence, no meta strings joined with middle dots, no `→` appended to
   links or buttons, no spaced em-dash labels.
7. **No generic copy**: nothing like "Welcome to your dashboard", "Unlock insights", "seamless",
   "powerful", exclamation marks, "Oops!". No mascot or illustration in empty/error states: text and an action.
8. **No scattered motion** (see Motion).
9. **No unmodified default look** of Tailwind/shadcn (stock blue focus ring, default radius,
   default grays). Everything uses the tokens above.
10. **No vanity widgets**: every number on screen is a metric the user needs, with a unit and a
    clear meaning; no fake trend sparklines or decorative "live" dots.
11. **No badge/pill sprinkling**: badges only encode status or type.
12. **Spend boldness in one place**: the chart and the numeric tables. If everything is emphasized,
    nothing is. Before finishing a screen, **remove one decorative element** and check that it still
    works.

Self-review step for the AI: before reporting a UI step as done, go through this list, take
screenshots at 360 / 768 / 1440 px in both themes, and state which items you checked and anything
you removed.

## Accessibility floor

AA contrast in both themes, visible keyboard focus, color never the only signal, reduced-motion
respected, semantic HTML (tables are real `<table>`s), correct `lang="fa"`/`dir="rtl"`, labelled
form controls and loading regions.
