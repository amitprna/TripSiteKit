---
name: trip-site-builder
description: >-
  Build a live, shareable group travel planning website for any destination in
  the world (e.g., Iceland, Japan, Italy, Goa, Switzerland) with the exact same
  calm journal UI, interactive maps, scaled flight curves, food tiles, editable
  checklist, and streaming Gemini assistant as the trip-site-kit template. Use
  when the user asks to build a travel website, trip planner site, or group trip
  site for a destination.
---

# Trip Site Builder

Create a complete group travel website for **any destination in the world** with
the exact UI, CSS tokens, animations, interactive SVG maps, flight curves, food
tiles, passphrase store, and streaming AI chat from `trip-site-kit`.

## Where the template lives

- Local starter repo: `trip-site-kit/` (in the workspace root or cloned from GitHub).
- Schema reference: `trip-site-kit/docs/DATA-SCHEMA.md`.
- Build instructions inside the repo: `trip-site-kit/AGENTS.md`.

## Non-negotiable rules

1. **Preserve the exact UI and engine.** Copy `src/`, `server/`, `scripts/`,
   `template.yaml`, `forwarder/`, `index.html`, `package.json`, `tsconfig.json`,
   and `vite.config.ts` from `trip-site-kit/` verbatim. Do NOT redesign the CSS,
   fonts (Sora + Geist Mono), blue highlight (`#0b62c4` / `#6cb6ff`), or page
   components unless the user explicitly asks.
2. **Never leave sample data behind.** Replace every Iceland sample entry in
   `data/trip.json`, `scripts/art-subjects.json`, `data/geo.json`, and
   `public/geo/` with verified facts and real coordinates for the new destination.
3. **Never write, print, or commit secrets.** Ask the user to run the hidden-input
   scripts (`set-owner.ps1`, `set-vertex-key.ps1`, `set-rapidapi-key.ps1`,
   `push-secrets.ps1`) themselves.
4. **Verify before deploying.** Check light & dark modes and 390px mobile +
   desktop viewports before declaring done. Commit, push, or deploy only when
   the user asks.

## Steps

1. **Collect destination details** (ask only what is missing):
   - Destination city, country, IANA timezone, currency, local language
   - Start and end dates (`YYYY-MM-DD`)
   - Departure cities / traveller groups (`bases`) and flights (or mark `pending: true`)
   - Hotel / base location (and optional office/venue)
   - Preferred pace, key sights, multi-day or day trips (walk or drive), food preferences
2. **Scaffold the new project folder** by copying `trip-site-kit/` (excluding
   `node_modules/`, `dist/`, `.build/`, `data/local-db.json`, `.env.local`, and
   old `public/art/` or `public/geo/` files).
3. **Write `data/trip.json`** following `docs/DATA-SCHEMA.md`:
   - Fill `trip`, `bases`, `places`, `days`, `features`, `weekend`, `dayTrips`,
     `excursions`, `stayInCity`, `optional`, `gettingAround`, `tickets`, `sim`,
     `food`, `checklist`, `nearby`, `phrases`, `tips`, `prices`, `map`,
     `transit`, `richText`, and `chat`.
   - Double-check all coordinates (`lat`, `lon`), seasonal closures, and local
     transport/currency accuracy.
4. **Generate real map geometry** (free OpenStreetMap + Natural Earth, no API keys):
   ```powershell
   npm install
   npm run geo
   npm run evenings
   npm run region
   npm run streets
   ```
5. **Generate illustrations, photos, and logos** (optional, confirm before bulk API calls):
   - Edit `scripts/art-subjects.json` with subjects for the new destination's `art` keys.
   - Generate 2–3 watercolour samples via `scripts/gen-art.mjs paint <keys>`, get
     user approval, then generate the remaining `paint` and `badge` illustrations.
   - For real place/dish photos, use Wikimedia Commons 960px thumbs (let the user
     pick from a contact sheet if curating many).
   - For company/transport logos not covered by built-in SVG pictograms, add
     128px PNGs in `public/logos/<id>.png`.
6. **Build and verify locally:**
   - Run `npm run build` (must pass `tsc --noEmit` and `vite build`).
   - Run `npm run dev` and inspect Gate, Before you go, Day pages, Trips, Walk/Drive
     maps, Food, Chat, and Feedback in both light/dark and 390px/desktop views.
7. **Deploy (only when asked):**
   - Have the user run `scripts/set-owner.ps1`, set their AI key, and run
     `npm run secrets` followed by `npm run deploy`.
