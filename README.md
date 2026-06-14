# Verdant — Personal Carbon Footprint Tracker

A fully client-side web application that helps individuals understand, track, and reduce their personal carbon footprint through data-driven habit logging and personalised insights.

🌐 **Live site:** https://naveenchowdarymaguluri.github.io/Verdant/
🧪 **Test suite:** https://naveenchowdarymaguluri.github.io/Verdant/tests.html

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
The insights engine analyses the user's own last-30-day log to surface:
1. Daily average vs stated goal
2. Highest-emission category and its percentage share
3. Food habit ratio (plant-based vs meat meals)
4. Transport habit ratio (low-carbon vs car trips)
5. Week-on-week trend direction
6. Total saved vs global average
7. A single concrete "next best action"

No external APIs are called. All computation is local.

### Data flow
```
User action → submitLog() → state.log[] → localStorage
                                 ↓
                          render functions
                                 ↓
                    Chart.js charts + DOM updates
```

---

## How the Solution Works

### User journey
1. **Landing page** — hero, features, CTA and demo mode
2. **3-step onboarding** — name → daily CO₂ goal → focus categories
3. **Dashboard** — greeting, 4 metric cards, category breakdown bars, 7-day trend chart, recent activity list, streak tracker, top insight card
4. **Log activity** — tab by category → select from 60+ activity cards → enter quantity → live CO₂e preview → save
5. **Activity log** — full history, filterable by category and time period, grouped by day
6. **Insights** — 6–7 auto-generated insight cards from real user data
7. **Progress** — daily bar chart, doughnut by category, milestone badges
8. **Settings** — update name, adjust goal, export data as JSON, clear all data

### CO₂e calculation
```
co2e (kg) = emission_factor (kg / unit) × quantity (units)
```

Example — driving 15 km in a petrol car:
```
co2e = 0.21 kg/km × 15 km = 3.15 kg CO₂e
```

Negative values are valid (e.g. solar generation offsets grid emissions).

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
| Equivalents | Non-empty strings for all value ranges |
| XSS sanitization | Script injection, HTML encoding, null/undefined |
| Input validation | Quantity bounds, goal range, type checking |
| Edge cases | Very large inputs, comparative correctness |

---

## Security

- **XSS prevention** — all user-supplied strings pass through `sanitize()` before any `innerHTML` insertion. Uses `element.textContent` assignment so the browser treats input as plain text, then reads back `innerHTML` for safely-escaped output.
- **Content Security Policy** — `<meta http-equiv="Content-Security-Policy">` restricts scripts to `'self'` and the Chart.js CDN, blocks inline scripts, and disables all network connections (`connect-src 'none'`).
- **Input validation** — quantity must be a positive number below 100,000; goal must be between 1–50; future dates are clamped to today; notes truncated to 100 characters.
- **Category allowlist** — `e.category` is validated against a known set before use as a CSS or object key.
- **No external data transmission** — fully client-side; zero network requests after initial page load.

---

## Accessibility

- **Skip navigation link** — visible on keyboard focus, jumps to `#main-content`
- **ARIA landmark roles** — `role="navigation"`, `role="main"`, `role="status"`
- **`aria-current="page"`** — updated dynamically on the active nav item
- **`aria-live="polite"`** — toast notifications announced to screen readers
- **`aria-expanded`** — hamburger button reflects open/closed state
- **`aria-label`** — all icon-only buttons carry descriptive labels
- **`aria-hidden="true"`** — decorative emoji icons hidden from accessibility tree
- **Focus indicators** — `:focus-visible` outlines on all interactive elements
- **Semantic HTML** — correct heading hierarchy, `<label>` on every input, landmark elements
- **High-contrast support** — `@media (prefers-contrast: high)` strengthens borders and outlines
- **Color is never the sole signal** — progress bars have text labels; states use both color and shape/icon

---

## Assumptions

1. Emission factors are country-averaged; UK grid intensity (0.233 kg/kWh) is used as default.
2. Food factors represent a typical 400–600 g meal portion; exact values vary by origin and cooking method.
3. Shopping emissions cover manufacturing only; use-phase and end-of-life are excluded.
4. Solar offset assumes generated electricity displaces UK grid electricity at the same intensity.
5. Users log activities manually; no automatic sensor or API-based tracking is implemented.
6. A "day" is defined in the user's local timezone via `new Date().toISOString().split('T')[0]`.

---

## Tech Stack

| Layer   | Technology |
|---------|------------|
| Markup  | HTML5 (semantic landmarks, ARIA) |
| Styles  | CSS3 (custom properties, responsive grid, dark mode) |
| Logic   | Vanilla JavaScript ES6+ (no framework) |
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
├── emissions.js — 60+ activity emission factors + helper functions
├── app.js       — State management, routing, rendering, chart logic
├── tests.html   — Test runner UI
├── tests.js     — 90+ unit and integration tests
└── README.md    — This file
```
