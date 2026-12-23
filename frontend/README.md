# Frontend

The Lagecheck web app: React with Vite, plain CSS, MapLibre for the map.
The API contract is in `../docs/api.md`. Logo files are in `public/`.

## Run it

Needs Node 24 (or 20 and later).

    npm install

**With the backend** (start it first, see the main README / `CLAUDE.md`, on port 8000):

    npm run dev              # http://localhost:5173

The dev server forwards `/api/...` to `http://localhost:8000`. Set `BACKEND_URL` to use another backend.

**Without the backend**, from the mock files in `public/mock/`:

    # PowerShell
    $env:VITE_USE_MOCKS="true"; npm run dev
    # bash
    VITE_USE_MOCKS=true npm run dev

Mock mode only knows the saved examples: Leopoldstraße 50 as a café (Check, Match, report) and
Leopoldstraße 50 with Herzogstraße 61 as cafés (Compare). Any other input says that the demo only has
these examples. The saved better-spots example is for Herzogstraße 61, which has no saved score, so
Check shows no better spots in mock mode.

**With Docker**, from the repository root, `docker compose up --build` serves the built app with nginx
on http://localhost:5173 and forwards `/api/` to the backend container.

Check that the built app draws the map and has no console errors (the CI job `docker-map-check` runs this
against `docker compose up --build`):

    npm run check:map            # BASE_URL=http://localhost:5173 by default

## Languages

German and English, with the switch DE | EN in the top bar. The language comes from `lang=de` or `lang=en` in
the link, else the last choice, else the browser. Every link the app makes carries `lang`, so a shared result
opens in the same language. The API sends its texts (reasons, tips, type names) in that language too.

A new text goes into both `src/strings.en.js` and `src/strings.de.js`. This check fails if one is missing (the
CI job `frontend-build` runs it):

    npm run check:strings

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `/api` | where the API is (a path on the same server, or a full URL) |
| `VITE_USE_MOCKS` | `false` | `true`: use `public/mock/` instead of the API |

Both are read at build time. See `.env.example`.

## Layout

    src/strings.en.js     all UI text in English; src/strings.de.js the same in German (Sie)
    src/strings.js        picks the texts of the page language
    src/lang.js           the page language and the DE | EN switch
    src/api.js            calls to the API, mock mode, error kinds
    src/url.js            screen and inputs in the URL, so results can be shared
    src/styles/           tokens.css (colours, type, spacing), base.css, print.css (A4 report)
    src/map/              MapView (MapLibre), Legend, markers (groups, colours, zoom levels, popup),
                          icons, mapStyle (recoloured positron), geo helpers
    src/components/       factor bar, reasons, counts, tables and states
    src/screens/          Check, Compare, Match, Report

Map tiles: OpenFreeMap (no key). Fonts: Barlow and Barlow Semi Condensed, self-hosted through @fontsource.
Map icons: Maki (`@mapbox/maki`, CC0); butcher and drugstore from Temaki (`@rapideditor/temaki`, CC0); U-Bahn
and S-Bahn stations as our own white U (blue circle) and S (green circle), not the official signs. Below
zoom 15 places are small dots, from 15 coloured circles with a white icon, from 17 with the name below.

## Screenshots

With the app and the backend running:

    npx playwright install chromium   # once
    npm run screenshots
    UI_LANG=de npm run screenshots    # the German version, files named ...-de-...

This saves every screen and state at 1440 px and 375 px wide, plus the report print preview and PDF,
to `screenshots/` (not in git).

## Build

    npm run build            # into dist/
