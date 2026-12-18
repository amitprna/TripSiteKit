# TripSiteKit

**Build a shared group travel website for any destination in minutes.**

Give everyone on your trip one link with the daily plan, flights, interactive maps, local food guide, personal checklist, and a built-in AI assistant. Swap the trip data for any country or city while keeping the exact same layout and features.

## What you get

- **Private per traveller, zero accounts:** Everyone picks a passphrase and their departure city. Their notes, checklist edits, and AI chats stay private to them and sync across devices.
- **Flights, maps, and food in one place:** Scaled flight curves with time-of-day skies and live status, pre-built walking and driving maps, a collapsible trip calendar, and filterable food tiles.
- **Built-in AI trip assistant:** Answers questions using the itinerary, each person's flights and notes, and live web search when needed.
- **Ready for any destination:** Includes an Iceland itinerary out of the box, plus [AGENTS.md](AGENTS.md) and a portable skill so an AI coding agent can rebuild it for Japan, Italy, Switzerland, or anywhere else in one request.

![Day plan showing the trip header, collapsible calendar, scaled flight curves with time-of-day skies, layover steps, and local phrase card](docs/screenshots/day.png)

<details>
<summary><strong>More screenshots (interactive maps, getting around, dark mode, sign-in)</strong></summary>

| | |
|---|---|
| ![Interactive trips map with Natural Earth coastline, travel-time chips, and route details](docs/screenshots/trips.png)<br>**Interactive trip maps & options** | ![Before you go page with Getting Around accordion, Save money tips, and editable checklist tiles](docs/screenshots/prep.png)<br>**Getting around & editable checklist** |
| ![Dark mode day plan with the built-in Trip assistant chat window open](docs/screenshots/dark.png)<br>**Dark mode & AI trip assistant** | ![Passphrase sign-in gate with departure city selector over illustrated landscape](docs/screenshots/signin.png)<br>**No-account passphrase sign-in** |

</details>

## Get started with an AI agent (fastest)

**You need:** An AI coding agent (such as Antigravity, Claude Code, Codex, or Cursor) and Node.js 20+.

1. Paste this repository link into your AI agent and ask for your trip:
   > "Clone this repo and follow `AGENTS.md` to build a travel planning website for **Japan** from **10–18 October** for 4 friends flying from **Bengaluru** and **London**."
2. The agent keeps the UI and backend untouched, writes `data/trip.json` for your destination, generates real OpenStreetMap routes and street maps, and starts a local preview for you to review.
3. Want to put it online for your group? Ask the agent to walk you through `npm run secrets` and `npm run deploy`.

<details>
<summary><strong>Run locally by hand</strong></summary>

**You need:** Node.js 20+ installed on your computer.

```powershell
git clone https://github.com/amitprna/TripSiteKit.git
cd TripSiteKit
npm install          # once
npm run dev
```

Open `http://localhost:5190`. Pick any departure city and enter any 6+ character passphrase to explore the included Iceland itinerary (works without any API keys).

To rebuild routes and street maps after editing `data/trip.json`:

```powershell
npm run geo          # routes, walk paths, country borders, base-city context
npm run evenings     # hotel -> evening spot routes
npm run region       # multi-day driving region maps
npm run streets      # street-level OpenStreetMap context per walk
```

To generate watercolour place illustrations and map stickers with Gemini (requires a Gemini or Vertex AI key in `.env.local`):

```powershell
node --env-file=.env.local scripts/gen-art.mjs paint
node --env-file=.env.local scripts/gen-art.mjs badge
```

</details>

<details>
<summary><strong>How it runs and how to deploy to AWS</strong></summary>

| Piece | Local | Deployed (AWS) |
|---|---|---|
| Frontend | Vite (`http://localhost:5190`) | Private S3 bucket behind CloudFront |
| API and streaming chat | Vite middleware (`server/dev-plugin.ts`) | Lambda Function URL (`RESPONSE_STREAM`) behind `/api/*` |
| Personal data and cache | `data/local-db.json` (gitignored) | DynamoDB single table (`k`, JSON `v`) |
| Secrets | `.env.local` (gitignored) | AWS SSM Parameter Store (`SecureString`) |
| AI assistant | Gemini (Vertex AI or AI Studio) | Gemini (Vertex AI or AI Studio) |
| Short URL (optional) | — | Netlify `forwarder/` proxy (`200!` rewrite) |

**You need:** AWS CLI configured (`default` profile) plus a Gemini API key or Google Cloud Vertex AI key.

1. Save your organiser passphrase and API keys locally into `.env.local` (inputs are hidden and never printed):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/set-owner.ps1
   powershell -ExecutionPolicy Bypass -File scripts/set-vertex-key.ps1   # or add GEMINI_API_KEY to .env.local
   powershell -ExecutionPolicy Bypass -File scripts/set-rapidapi-key.ps1 # optional: live flight status
   ```
2. Push keys to AWS SSM and deploy:
   ```powershell
   npm run secrets   # once (or whenever a key changes)
   npm run deploy    # builds site + Lambda, deploys CloudFormation, uploads S3, invalidates CloudFront
   ```
3. Optional short link: drag the updated `forwarder/` folder onto Netlify Drop (`https://app.netlify.com/drop`).

</details>

<details>
<summary><strong>Project layout and data schema</strong></summary>

```text
TripSiteKit/
├── AGENTS.md                 Ordered instructions for AI agents adapting to a new destination
├── docs/DATA-SCHEMA.md       Field-by-field reference for data/trip.json
├── skills/trip-site-builder/ Portable AI skill (SKILL.md)
├── data/
│   ├── trip.json             All destination data (flights, days, maps, food, transport, checklist)
│   └── geo.json              Pre-built routes, walks, roads, and borders
├── src/
│   ├── variants/journal.*    Main shell, parallax header, day layout
│   ├── shared/               Calendar, flights, maps, street maps, drive trips, food, transport, chat, gate
│   ├── lib/                  Data loader, passphrase store, Open-Meteo weather, solar sunset
│   └── styles/               Plain CSS tokens (light and dark), calendar, transport, layout
├── server/                   Shared API handler for Vite dev and AWS Lambda (response streaming)
├── scripts/                  Map builders, Gemini art generator, AWS deploy, secrets, teardown
├── template.yaml             AWS SAM / CloudFormation infrastructure
└── forwarder/                Optional Netlify short-URL proxy
```

See [docs/DATA-SCHEMA.md](docs/DATA-SCHEMA.md) for every field supported in `data/trip.json`.

</details>

<details>
<summary><strong>Remove everything / Undo</strong></summary>

When a trip ends, back up the DynamoDB table and delete all AWS resources in one command:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/teardown.ps1 -StackName trip-site -ParamPrefix /trip-site
```

For local use only, delete the project folder.

</details>

MIT Licence — see [LICENSE](LICENSE).
