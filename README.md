# Remote Team Overlap Board

See every remote teammate's local time and current weather, and the hours of the day when **everyone** is working.
Built for distributed teams, for example a Manila-based developer working with a lead in London and a client in Sydney.

**Stack:** React 19 · TypeScript (strict) · Open-Meteo REST API · esbuild · Node test runner · Playwright

## Features

- **City search** against the Open-Meteo Geocoding API: debounced, cancels stale requests, and works fully with the
  keyboard (ARIA combobox: ↑/↓, Enter, Escape).
- **Live local time** and UTC offset for each teammate. Daylight-saving changes are handled through the browser's
  `Intl` time-zone database.
- **Current weather** from the Open-Meteo Forecast API, refreshed every 15 minutes, with loading, error and retry states.
- **Shared working hours** calculated across all time zones, including night shifts that cross midnight, and shown on
  your own clock as text and as a 24-hour bar.
- Editable working hours and names. The team is **saved in `localStorage`** and re-validated on load.
- Responsive from 320 px phones to desktop, with labelled controls, live regions, visible focus and AA-contrast colours.
- Strict Content-Security-Policy: the page can only talk to the two Open-Meteo hosts.

## Run it

Requires Node.js 22.6 or newer.

```bash
npm install
npm run dev        # http://localhost:5173, rebuilds on save
npm run build      # production files in dist/ (static: host on GitHub Pages, Netlify, Cloudflare Pages…)
```

## Test it

```bash
npm run typecheck  # TypeScript strict mode
npm test           # unit tests: time-zone maths, API client, saved-data validation
npx playwright install chromium   # once
npm run test:e2e   # real browser: search, add, edit hours, weather error + retry, reload, 4 screen widths, a11y basics
```

No Playwright browser downloaded? Run the end-to-end test in Microsoft Edge or Chrome that is already installed:
`E2E_CHANNEL=msedge npm run test:e2e` (PowerShell: `$env:E2E_CHANNEL='msedge'; npm run test:e2e`).

**Latest results (28 Nov 2026):** typecheck clean · 16/16 unit tests · 12/12 end-to-end checks (in Edge).

The end-to-end test mocks the Open-Meteo API, so it runs offline and never depends on today's weather.

## How it works

```
src/
  lib/time.ts         pure time-zone maths: UTC offsets, working hours → UTC intervals, intersections
  lib/api.ts          typed Open-Meteo client: builds URLs, validates every response, friendly ApiError messages
  lib/team.ts         team model + validation of data loaded from localStorage
  hooks.ts            useNow (ticks on the minute), useDebounced, usePersistentState
  components/         CitySearch (combobox), TeammateCard (memoised), OverlapBar
  App.tsx             state and composition
tests/                unit tests (node:test) and the Playwright end-to-end test
scripts/build.mjs     esbuild build + dev server
```

**Key decision: compare everyone on one clock.** Each teammate's local working hours are converted to minutes of the
UTC day (0–1439), split at midnight when needed. The shared hours are the intersection of those intervals, which is
then converted back to the viewer's time zone for display. Because this logic is pure TypeScript with no React and no
network, it is fully unit-tested.

**Known limits:** working days are Monday to Friday in each teammate's own zone. Public holidays are not considered.

## Credits

Weather and geocoding data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Built by Maria Zha-Zha Cornillez Bio with
AI-assisted development.
