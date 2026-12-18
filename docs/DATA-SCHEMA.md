# `data/trip.json` Schema Reference

Every piece of destination content in the site comes from `data/trip.json`. The React components read these exact fields directly.

## Top-level sections

| Key | Required | What it powers |
|---|---|---|
| `trip` | Yes | Site title, destination city/country, dates, timezone, hub coordinates, hotel/airport/office places, typical weather |
| `bases` | Yes | Departure cities shown at sign-in and on the Flights card, plus each group's `flights` and `layovers` |
| `places` | Yes | Named places referenced by `days[].evening` (with coordinates, `art` key, `blurb`, `stop`) |
| `days` | Yes | One entry per date from `trip.start` to `trip.end`; drives the Calendar and every Day page |
| `features` | No | Highlight card shown on matching `dates[]` (supports bottom toggle tabs: `items`, `terms`, `kind: "markets"`) |
| `weekend` | No | Multi-day trip picker map + full pages (`kind: "walk"` or `kind: "drive"` with hour-by-hour plan, budget, open/closed, webcams) |
| `dayTrips` | No | Day-trip options map + detail cards |
| `excursions` | No | Full day-trip pages with numbered walking map (`WalkMap`) linked via `excursions[].dayTrip` |
| `stayInCity` | No | "Staying in `<city>` instead?" cards shown on weekend days and at the bottom of Trips |
| `optional` | No | "Optional, if you have time" cards on the Trips page |
| `gettingAround` | No | Accordion sections (`modes`, `zones`, `airport`, `ride`) + always-visible `save` money card on Before you go |
| `tickets` | No | Ticket/pass comparison inside Getting Around (`recommend`, `why`, `options`, optional `sums`, `extras`, `buy`, `notes`, `app`) |
| `sim` | No | Collapsible "SIM and mobile data" cards on Before you go |
| `food` | No | Full Food page: filter chips (`cats`), meal groups (`meals`), dish photo tiles (`items` with `veg` badge), `tips`, `words`, optional `comfort` |
| `checklist` | Yes | Editable checklist tiles (`group`, `icon`, `tone`, `items[]`) — users can customize and add their own items per passphrase |
| `nearby` | Yes | Walking-distance places near `hotel` (and optional `office`) shown on Day pages |
| `phrases` | No | Rotating daily phrase card (`[localWord, englishMeaning, pronunciation?]`) |
| `tips` | No | Rotating daily "Good to know" card |
| `prices` | No | "What things cost" reference list on Day pages |
| `markets` | No | Chip-selectable list of seasonal markets/events (shown when a `feature` has `kind: "markets"`) |
| `map` | No | Map labels & context: `homeCountry`, `cityLabels`, `countrySpots`, `countryCores`, `dayTripRegion` |
| `transit` | No | Live transit config (`provider: "none"` or `"mvg"`, custom `lineColors`, optional `boards`) |
| `richText` | No | Extra `localWords` (italic amber) and `extraPlaces` (bold ink) highlighted automatically in all prose and chat answers |
| `chat` | No | Custom starter `suggestions`, `dayExamples`, and `extraContext` injected into Gemini's system prompt |

## Key field details

### `trip`
```json
{
  "title": "Iceland Trip",
  "shortTitle": "Iceland",
  "kicker": "Iceland trip",
  "subtitle": "14–19 May 2027",
  "city": "Reykjavík",
  "country": "Iceland",
  "language": "Icelandic",
  "currency": "ISK",
  "start": "2027-05-14",
  "end": "2027-05-19",
  "tz": "Atlantic/Reykjavik",
  "tzOffset": "+00:00",
  "heroArt": "reykjavik",
  "hub": { "name": "Reykjavík", "lat": 64.1466, "lon": -21.9426 },
  "typicalWeather": { "max": 9, "min": 4, "code": 2 },
  "places": {
    "hotel": { "name": "...", "address": "...", "lat": 0, "lon": 0, "art": "hotel", "checkIn": "YYYY-MM-DD", "checkInFrom": "15:00", "checkOut": "YYYY-MM-DD", "checkOutBy": "11:00", "nights": 5, "breakfast": "...", "station": "...", "phone": "..." },
    "airport": { "name": "...", "address": "...", "lat": 0, "lon": 0, "art": "airport" }
  }
}
```

### `days[]`
- `kind`: `"travel"` | `"office"` | `"weekend"` | `"explore"` | `"free"`
- `map`: `"arrival"` | `"departure"` | `"commute"` | `"weekend"` | `"explore"` (or any custom route key present in `data/geo.json` `routes`)
- `weekend: true`: renders the Weekend picker + `stayInCity` view on that day page
- `evening`: place ID from `places` (adds an Evening card and an "Evening idea" toggle button on the day's map when `geo.evenings[id]` exists)

### `weekend.options[]`
- `kind: "walk"` (default): renders a street-level `WalkMap` with numbered `stops[]` (built from `geo.walks["wk-" + id]`)
- `kind: "drive"`: renders `DriveTrip` with a regional driving map (`geo.regions[id]`), `peaks[]`, `days[]` hour-by-hour timelines, `budget[]`, `open`/`closed`/`skip`, `van[]`, `tips[]`, and `webcams[]`

### Artwork keys (`art`)
- Every `art` string (e.g. `"hallgrimskirkja"`) maps to:
  - `/art/paint/<key>.webp` for cards and city maps
  - `/art/badge/<key>.webp` for stickers on `OptionsMap`
- If a file does not exist yet, the UI falls back cleanly to a line icon without breaking layout.
