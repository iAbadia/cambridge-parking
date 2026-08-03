# Cambridge Free Parking

Shows which on-street parking in Cambridge, UK is free (no restriction in
effect) for a given day of week and time.

Live at: https://iabadia.github.io/cambridge-parking/

## Scope

Cambridge, UK doesn't publish on-street parking restrictions as open data —
the council's official portal (Cambridgeshire Insight) is unreachable, and
its one relevant dataset was a stale 2014 space-count CSV that wouldn't have
helped anyway. The only usable source is **OpenStreetMap**, where
contributors tag streets with the `parking:*` scheme
([wiki](https://wiki.openstreetmap.org/wiki/Key:parking:condition)) —
whether parking is allowed per side of the street, under what condition
(residents-only, no parking, etc.), and occasionally an actual day/time rule.

Coverage is real but sparse: as of writing, only ~230 street sides across
~116 streets have any tagged parking information, and only a couple carry
an actual conditional day/time rule — most tagged sides are simply "always
allowed" or "never allowed". Streets with no OSM tagging don't appear at
all. Because it's community-maintained, this should improve over time as
more of Cambridge gets surveyed — which is also why this refreshes on a
schedule rather than being a one-off snapshot.

Always check posted signage before relying on this.

## How it works

- `scripts/fetch-parking-data.mjs` queries the Overpass API for every way
  tagged with `parking:*`/`parking:condition:*`/`parking:lane:*` within a
  bounding box around Cambridge, interprets each side's tags into a
  free/restricted/conditional status (parsing the OSM
  `access:conditional` opening-hours-style rules where present), and writes
  `public/data/street-parking.json`.
- The frontend (Vite + React + MapLibre GL) loads that JSON and, client-side,
  computes free/restricted/unknown status per street segment for whatever
  day/time is selected.
- A scheduled GitHub Action (`.github/workflows/refresh-data.yml`) reruns the
  fetch script weekly and commits the data file if it changed, which
  triggers a redeploy — so new OSM tagging shows up here automatically.

## Development

```sh
npm install
npm run fetch-data   # refresh public/data/street-parking.json
npm run dev
```
