# Cambridge Free Parking

Shows which of Cambridge, MA's ~3,300 metered on-street parking spaces are free
(no payment or time limit in effect) for a given day of week and time.

Live at: https://iabadia.github.io/cambridge-parking/

## Scope

Cambridge's [Open Data Portal](https://data.cambridgema.gov) doesn't publish a
citywide dataset of parking-regulation signage — no-parking zones,
permit-only blocks, and time-limit signs aren't structured data anywhere. The
only dataset with real per-location day/time enforcement rules is **Metered
Parking Spaces**, so that's what this app covers. It does not know about:

- Resident-permit-only streets (only rough 14-neighborhood boundary outlines
  exist, with no per-street hours)
- Street cleaning bans (the schedule only exists as an annual PDF, not
  structured data)
- Any other posted signage

Always check posted signage before relying on this.

## How it works

- `scripts/fetch-parking-data.mjs` pulls the **Metered Parking Spaces** and
  **Street Centerline** datasets from Cambridge's Socrata API, matches each
  meter to its nearest street (the meter dataset has no street name field),
  parses the free-text operating-hours field into structured day/time rules,
  and writes `public/data/metered-parking.json`.
- The frontend (Vite + React + MapLibre GL) loads that JSON and, client-side,
  computes free/enforced/unknown status per meter for whatever day/time is
  selected.
- A scheduled GitHub Action (`.github/workflows/refresh-data.yml`) reruns the
  fetch script weekly and commits the data file if it changed, which
  triggers a redeploy.

### Operating-hours parsing assumption

When a meter's operating-hours text gives a time range but no explicit day
range (the common case), it's assumed to be enforced Monday–Saturday, free
Sunday. This matches every day-qualified example in the live dataset (none
mention Sunday) and standard Cambridge/Boston meter signage convention. It's
called out in the app's disclaimer, not hidden.

## Development

```sh
npm install
npm run fetch-data   # refresh public/data/metered-parking.json
npm run dev
```
