# Verdant — Personal Carbon Footprint Tracker

A fully client-side web application that helps individuals **understand**, **track**, and **reduce** their carbon footprint through **simple actions** and **personalised insights**.

🌐 **Live site:** https://naveenchowdarymaguluri.github.io/Verdant/
🧪 **Test suite:** https://naveenchowdarymaguluri.github.io/Verdant/tests.html

---

## Problem Statement Alignment

> *"Design a solution that helps individuals understand, track, and reduce their carbon footprint through simple actions and personalized insights."*

| Requirement | How Verdant addresses it |
|---|---|
| **Understand** | Live CO₂e preview while logging; real-world equivalents ("like 10 km in a petrol car"); 7-day trend chart; category breakdown bars; science-backed emission factors shown on every activity card |
| **Track** | One-tap daily logging across 4 categories and 43 activities; persistent history grouped by day; 7-day streak tracker; 30-day daily bar chart; doughnut chart by category; month-on-month progress stats |
| **Reduce** | Daily goal progress bar with over-budget alert; week-on-week trend card; "Next best action" insight card with a single concrete tip; comparison vs. global average (14.2 kg/day); milestone badges rewarding consistent low-carbon choices |
| **Simple actions** | 3-step onboarding (under 60 seconds); activity selection requires only two taps + one number; Quick Log buttons for the most common activities; no account or backend required; works offline |
| **Personalised insights** | 7 auto-generated insight cards built from the user's own last-30-day log: daily average vs stated goal, biggest category, plant-based vs meat ratio, low-carbon vs car trip ratio, week-on-week trend, global saving, and a single prioritised "next best action" |

---

## Chosen Vertical

**Environmental Sustainability — Personal Carbon Management**

Verdant targets individuals who want to live more sustainably but lack clear visibility into which daily habits drive their emissions. The assistant persona is a non-judgmental sustainability coach that converts abstract CO₂ statistics into concrete, personalised next actions.

---

## Approach & Logic

### Core philosophy

Most sustainability tools overwhelm users with global or national statistics. Verdant focuses entirely on the *personal* level — logging specific daily actions and immediately showing their CO₂e (carbon dioxide equivalent) impact in real terms.

### Emission factor database (`emissions.js`)

All calculations use science-backed emission factors (kg CO₂e per unit):

| Category  | Source |
|-----------|--------|
| Transport | DEFRA 2023 Greenhouse Gas Reporting Conversion Factors |
| Food      | Poore & Nemecek (2018) lifecycle analysis |
| Energy    | UK National Grid carbon intensity (0.233 kg/kWh) |
| Shopping  | Product lifecycle assessment industry averages |

### Personalised insights engine

The insights engine (`app.js` §13 — Insight Card Builders) analyses the user's own last-30-day log to surface up to 7 context-aware cards:

1. **Daily average vs stated goal** — confirms whether the user is on target
2. **Biggest category** — shows which domain offers the highest reduction potential
3. **Food choices** — plant-based vs meat meal ratio with maximum savings estimate
4. **Transport habits** — low-carbon vs car-trip ratio with swap suggestion
5. **Week-on-week trend** — directional change with explanation
6. **Beating the global average** — kg saved compared to world average (14.2 kg/day)
7. **Next best action** — one concrete, prioritised reduction tip based on top category

No external APIs are called. All computation is local and runs in under 5 ms.

### Architecture

```
emissions.js        — CO₂e factor database (43 activities, 4 categories)
app.js §1–4        — Constants, State, Storage, Validation
app.js §5–8        — Security, Date utils, Number utils, Data transforms (pure)
app.js §9–10       — DOM helpers, HTML builders
app.js §11         — App controller (routing + all view controllers)
app.js §12         — Dashboard sub-renderers (category bars, goal bar, streak)
app.js §13         — Insight card builders (7 pure functions, one per insight type)
app.js §14         — Chart renderers (trend line, daily bar, category doughnut)
app.js §15–16      — Milestone renderer, demo data seed
```

### Data flow

```
User selects activity → quantity input → live CO₂e preview
           ↓
      App.submitLog()
           ↓
   Validator.quantity() + Validator.goal()
           ↓
     state.log[] ← LogEntry appended
           ↓
   localStorage (save())
           ↓
   render functions → Chart.js + DOM
           ↓
   Insight builders (pure) → personalised cards
```

---

## How the Solution Works

### User journey

1. **Landing page** — hero, feature highlights, CTA ("Get started") and demo mode
2. **3-step onboarding** — name → daily CO₂ goal → focus categories (≤60 s total)
3. **Dashboard** — greeting, 4 metric cards, category breakdown bars, 7-day trend chart, recent activity list, streak tracker, top insight card
4. **Log activity** — tab by category → select from 43 activity cards → enter quantity → live CO₂e preview → save
5. **Activity log** — full history, filterable by category and time period, grouped by day with daily totals
6. **Insights** — 7 auto-generated cards tailored to the user's actual logged data
7. **Progress** — daily bar chart, doughnut by category, 8 milestone badges
8. **Settings** — update name, adjust goal, export data as JSON, clear all data

### CO₂e calculation

```
co2e (kg) = emission_factor (kg / unit) × quantity (units)
```

Example — driving 15 km in a petrol car:
```
co2e = 0.21 kg/km × 15 km = 3.15 kg CO₂e
```

Negative values are valid for offsets (e.g. solar generation reduces net household emissions).

---

## Code Architecture Highlights

### Named constants (no magic numbers)
```js
const GLOBAL_AVG_DAILY_KG = 14.2;   // source: Our World in Data 2023
const CATEGORIES = ['transport', 'food', 'energy', 'shopping'];
```

### Centralised validation (Validator object)
```js
Validator.quantity(val)  // → { ok: boolean, error?: string }
Validator.goal(val)      // → { ok: boolean, error?: string }
Validator.name(val)      // → { ok: boolean, error?: string }
Validator.category(cat)  // → boolean
```

### Pure data transforms (side-effect free)
```js
sumCO2(entries)          // → number
catBreakdown(entries)    // → { transport, food, energy, shopping }
groupByDay(entries)      // → { 'YYYY-MM-DD': LogEntry[] }
uniqueDays(entries)      // → string[]
calcStreak()             // → number
```

### View dispatch map (replaces chained if/else)
```js
const renderers = {
  dashboard: () => App.refreshDashboard(),
  log:       () => App.refreshLogView(),
  history:   () => App.renderHistory(),
  insights:  () => App.renderInsights(),
  progress:  () => App.renderProgress(),
  settings:  () => App.loadSettings(),
};
renderers[viewId]?.();
```

---

## Running the Tests

Open `tests.html` in any modern browser, or serve locally:

```bash
# Python
python -m http.server 8080

# Node
npx serve .
```

Then visit `http://localhost:8080/tests.html`

### Test coverage (90+ tests across 15 sections)

| Section | What is tested |
|---------|----------------|
| Transport emission factors | All 12 modes, linear scaling, zero-emission modes |
| Food emission factors | Dietary hierarchy, scaling, multi-meal values |
| Energy emission factors | Grid electricity, solar offsets, appliance cycles |
| Shopping emission factors | Device manufacturing, delivery, clothing |
| `sumCO2` utility | Empty arrays, negatives, missing fields, large sets |
| `fmt1` / `fmt2` formatting | Rounding, trailing zeros, edge values |
| `catBreakdown` utility | Grouping, unknown categories, all-four tracking |
| `groupByDay` utility | Date grouping, empty input, single entries |
| `uniqueDays` utility | Deduplication, empty arrays |
| EMISSIONS data integrity | Required fields, unique IDs, minimum activity counts |
| `getActivity` lookup | Valid and invalid IDs and categories |
| `getEquivalent` | Non-empty strings for all value ranges |
| XSS sanitization | Script injection, HTML encoding, null/undefined |
| Input validation | Quantity bounds, goal range, type checking |
| Edge cases | Very large inputs, comparative correctness |

---

## Security

- **XSS prevention** — all user-supplied strings pass through `sanitize()` before any `innerHTML` insertion. Uses `element.textContent` assignment so the browser treats input as plain text, then reads back `innerHTML` for safely-escaped output.
- **Content Security Policy** — `<meta http-equiv="Content-Security-Policy">` restricts scripts to `'self'` and the Chart.js CDN, blocks all external connections (`connect-src 'none'`), and limits style sources.
- **Input validation** — quantity must be a positive number below 100,000; goal must be between 1–50 kg; future dates are clamped to today; notes truncated to 100 characters.
- **Category allowlist** — `Validator.category()` checks `e.category` against `CATEGORIES` before any CSS or object key use.
- **No external data transmission** — fully client-side; zero network requests after initial page load.

---

## Accessibility

- **Skip navigation link** — visible on keyboard focus, jumps to `#main-content`
- **ARIA landmark roles** — `role="navigation"`, `role="main"`, `role="status"`
- **`aria-current="page"`** — updated dynamically on the active nav item by `App.showView()`
- **`aria-live="polite"`** — toast notifications announced to screen readers without interrupting flow
- **`aria-expanded`** — hamburger button reflects open/closed state on toggle
- **`aria-label`** — all icon-only buttons carry descriptive labels; CO₂ spans include full values
- **`aria-hidden="true"`** — decorative emoji icons excluded from the accessibility tree
- **Focus indicators** — `:focus-visible` outlines on all interactive elements
- **Semantic HTML** — correct heading hierarchy, `<label>` on every input, landmark elements
- **High-contrast support** — `@media (prefers-contrast: high)` strengthens borders and outlines
- **Color is never the sole signal** — progress bars have text labels; states use both color and shape/icon

---

## Assumptions

1. Emission factors are country-averaged; UK grid intensity (0.233 kg/kWh) is used as the default for electricity and EV charging.
2. Food factors represent a typical 400–600 g meal portion; exact values vary by origin and cooking method.
3. Shopping emissions cover manufacturing only; use-phase and end-of-life are excluded.
4. Solar offset assumes generated electricity displaces UK grid electricity at the same intensity (0.18 kg/kWh net saving after panel manufacture amortisation).
5. Users log activities manually; no automatic sensor or API-based tracking is implemented.
6. A "day" is defined in the user's local timezone via `new Date().toISOString().split('T')[0]`.
7. Global average daily footprint (14.2 kg CO₂e) is taken from Our World in Data 2023 global per-capita figures.

---

## Tech Stack

| Layer   | Technology |
|---------|------------|
| Markup  | HTML5 (semantic landmarks, ARIA) |
| Styles  | CSS3 (custom properties, responsive grid, dark mode) |
| Logic   | Vanilla JavaScript ES2021 (no framework, no build step) |
| Charts  | Chart.js 4.4.1 (line, bar, doughnut) |
| Storage | `localStorage` (no backend, no account required) |
| Hosting | GitHub Pages |
| Tests   | Custom zero-dependency test runner (browser-native) |

---

## Project Structure

```
verdant/
├── index.html   — SPA: landing, onboarding, and all 5 app views
├── style.css    — Design system, responsive layout, dark mode, a11y
├── emissions.js — 43-activity CO₂e database + JSDoc-annotated helpers
├── app.js       — 17-section architecture: state, routing, rendering, charts, insights
├── tests.html   — Test runner UI
├── tests.js     — 90+ unit and integration tests across 15 sections
└── README.md    — This file
```
