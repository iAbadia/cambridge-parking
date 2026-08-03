// Builds public/data/metered-parking.json from two City of Cambridge Open Data
// (Socrata) datasets:
//   - Metered Parking Spaces (kvrt-t8v3): one polygon per physical meter/space,
//     with rate, max time, and a free-text "operation hours" enforcement window.
//   - Street Centerline (3d3q-sfd6): named street segments, used to label each
//     meter with its nearest street (the meter dataset itself has no street name).
//
// Cambridge does not publish a citywide dataset of parking-regulation signs
// (no-parking zones, permit-only blocks, time-limit signs), so this pipeline
// only covers metered spaces — the one dataset with real per-location day/time
// enforcement data. See README for that scoping decision.
//
// Run with: npm run fetch-data
import { writeFile, mkdir } from 'node:fs/promises'

const METERS_DATASET = 'kvrt-t8v3'
const STREETS_DATASET = '3d3q-sfd6'
const OUT_DIR = new URL('../public/data/', import.meta.url)
const PAGE_SIZE = 5000

async function fetchAll(datasetId) {
  const rows = []
  let offset = 0
  for (;;) {
    const url = `https://data.cambridgema.gov/resource/${datasetId}.json?$limit=${PAGE_SIZE}&$offset=${offset}`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`)
    const page = await res.json()
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
    offset += PAGE_SIZE
  }
  return rows
}

// --- Geometry helpers ---------------------------------------------------

function polygonCentroid(geom) {
  // Vertex average is good enough for tiny (few-meter) parking-space polygons.
  let sumLon = 0
  let sumLat = 0
  let count = 0
  const rings = geom.type === 'MultiPolygon' ? geom.coordinates.flat() : geom.coordinates
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      sumLon += lon
      sumLat += lat
      count++
    }
  }
  return [sumLon / count, sumLat / count]
}

// Great-enough local projection for nearest-neighbor comparisons across a
// city-sized area: scale longitude by cos(latitude) so x/y degrees are
// comparable, then do ordinary point-to-segment distance.
const LAT_REF = (42.35 * Math.PI) / 180
const COS_LAT = Math.cos(LAT_REF)

function project([lon, lat]) {
  return [lon * COS_LAT, lat]
}

function distToSegmentSq(p, a, b) {
  const [px, py] = p
  const [ax, ay] = a
  const [bx, by] = b
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return (px - cx) ** 2 + (py - cy) ** 2
}

function buildStreetSegments(streetRows) {
  const segments = []
  for (const row of streetRows) {
    const geom = row.the_geom
    if (!geom) continue
    const name = (row.street || '').trim()
    if (!name) continue
    const lines = geom.type === 'MultiLineString' ? geom.coordinates : [geom.coordinates]
    for (const line of lines) {
      for (let i = 0; i < line.length - 1; i++) {
        segments.push({
          a: project(line[i]),
          b: project(line[i + 1]),
          name,
        })
      }
    }
  }
  return segments
}

// Simple grid index over projected coordinates so nearest-street lookups
// don't require scanning every one of ~7k segments per meter.
const CELL_SIZE = 0.002 // ~200m in projected-degree units

function buildGrid(segments) {
  const grid = new Map()
  const key = (cx, cy) => `${cx},${cy}`
  for (const seg of segments) {
    const minX = Math.min(seg.a[0], seg.b[0])
    const maxX = Math.max(seg.a[0], seg.b[0])
    const minY = Math.min(seg.a[1], seg.b[1])
    const maxY = Math.max(seg.a[1], seg.b[1])
    const cx0 = Math.floor(minX / CELL_SIZE)
    const cx1 = Math.floor(maxX / CELL_SIZE)
    const cy0 = Math.floor(minY / CELL_SIZE)
    const cy1 = Math.floor(maxY / CELL_SIZE)
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const k = key(cx, cy)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(seg)
      }
    }
  }
  return grid
}

function nearestStreetName(grid, point) {
  const p = project(point)
  const cx = Math.floor(p[0] / CELL_SIZE)
  const cy = Math.floor(p[1] / CELL_SIZE)
  let best = null
  let bestDist = Infinity
  // Expand the search ring until we find at least one candidate segment,
  // then search one extra ring out to make sure nothing closer was just
  // across a cell boundary, then stop.
  let foundAtRadius = null
  for (let radius = 0; radius <= 20; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue // ring only
        const cell = grid.get(`${cx + dx},${cy + dy}`)
        if (!cell) continue
        for (const seg of cell) {
          const d = distToSegmentSq(p, seg.a, seg.b)
          if (d < bestDist) {
            bestDist = d
            best = seg.name
          }
        }
      }
    }
    if (best !== null && foundAtRadius === null) foundAtRadius = radius
    if (foundAtRadius !== null && radius >= foundAtRadius + 1) break
  }
  return best
}

// --- Operating-hours parsing ---------------------------------------------
//
// The "operationh" field is free text written by different people over time.
// We've inventoried every distinct value in the live dataset (25 patterns)
// and this parser covers all of them. Unrecognized formats fall back to
// `null` (treated as "unknown" in the UI, never assumed free or enforced).
//
// A documented assumption: when a clause gives a time range but no explicit
// day range (the common case), we assume Monday-Saturday enforcement and
// Sunday free. This matches every day-qualified example in the dataset (none
// mention Sunday) and standard Cambridge/Boston meter signage convention.
// It's surfaced in the UI disclaimer rather than hidden.

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MON_SAT = [1, 2, 3, 4, 5, 6]

function parseDayToken(token) {
  const t = token.slice(0, 3).toLowerCase()
  const idx = DAY_NAMES.indexOf(t)
  return idx === -1 ? null : idx
}

function expandDayRange(startIdx, endIdx) {
  const days = []
  let i = startIdx
  for (;;) {
    days.push(i)
    if (i === endIdx) break
    i = (i + 1) % 7
    if (days.length > 7) break // safety
  }
  return days
}

function extractDays(clause) {
  const rangeMatch = clause.match(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*-\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i)
  if (rangeMatch) {
    const start = parseDayToken(rangeMatch[1])
    const end = parseDayToken(rangeMatch[2])
    if (start !== null && end !== null) return { days: expandDayRange(start, end), rest: clause.replace(rangeMatch[0], ' ') }
  }
  const singleMatch = clause.match(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i)
  if (singleMatch) {
    const idx = parseDayToken(singleMatch[1])
    if (idx !== null) return { days: [idx], rest: clause.replace(singleMatch[0], ' ') }
  }
  return { days: MON_SAT, rest: clause }
}

function parseTimeToken(tok, { defaultMeridiem } = {}) {
  const m = tok.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i)
  if (!m) return null
  let hour = parseInt(m[1], 10)
  const minute = m[2] ? parseInt(m[2], 10) : 0
  let meridiem = m[3] ? m[3].toLowerCase() : defaultMeridiem
  if (!meridiem) return null
  if (hour === 12) hour = 0
  if (meridiem === 'pm') hour += 12
  return hour * 60 + minute
}

function extractTimeRange(clause) {
  const cleaned = clause.replace(/[()]/g, ' ').trim()
  const parts = cleaned.split(/\s*(?:-|to|–|—)\s*/i).filter(Boolean)
  if (parts.length !== 2) return null

  // "8 to 8" / "8 to 6": bare numbers with no am/pm marker anywhere in either
  // token mean "N am to M pm" (the only convention consistent with every
  // other explicitly-marked entry in this dataset).
  const bothBare = parts.every((p) => !/am|pm/i.test(p))
  const start = parseTimeToken(parts[0], { defaultMeridiem: bothBare ? 'am' : undefined })
  const end = parseTimeToken(parts[1], { defaultMeridiem: bothBare ? 'pm' : undefined })
  if (start === null || end === null) return null
  return [start, end]
}

function parseOperationHours(raw) {
  if (!raw || !raw.trim()) return null
  const normalized = raw.replace(/[–—]/g, '-').trim()
  const clauses = normalized.split(';').map((c) => c.trim()).filter(Boolean)
  const rules = []
  for (const clause of clauses) {
    const { days, rest } = extractDays(clause)
    const range = extractTimeRange(rest)
    if (!range) return null // unrecognized format: whole field is "unknown"
    rules.push({ days, start: range[0], end: range[1] })
  }
  return rules.length ? rules : null
}

function parseMaxTime(raw) {
  if (!raw) return null
  const m = raw.match(/(\d+)\s*(hour|minute)/i)
  if (!m) return null
  const n = parseInt(m[1], 10)
  return m[2].toLowerCase().startsWith('hour') ? n * 60 : n
}

function parseRate(raw) {
  if (!raw) return null
  const n = parseFloat(raw.replace('$', ''))
  return Number.isFinite(n) ? n : null
}

// --- Main -----------------------------------------------------------------

async function main() {
  await mkdir(OUT_DIR, { recursive: true })

  console.log('Fetching metered parking spaces...')
  const meterRows = await fetchAll(METERS_DATASET)
  console.log(`  ${meterRows.length} rows`)

  console.log('Fetching street centerlines...')
  const streetRows = await fetchAll(STREETS_DATASET)
  console.log(`  ${streetRows.length} rows`)

  const segments = buildStreetSegments(streetRows)
  console.log(`Built ${segments.length} street segments, indexing...`)
  const grid = buildGrid(segments)

  let unparsedHours = 0
  let noStreetMatch = 0

  const features = []
  for (const row of meterRows) {
    if (!row.the_geom) continue
    const centroid = polygonCentroid(row.the_geom)
    const street = nearestStreetName(grid, centroid)
    if (!street) noStreetMatch++

    const hours = parseOperationHours(row.operationh)
    if (row.operationh && !hours) unparsedHours++

    features.push({
      id: row.space_id || null,
      street: street || 'Unknown street',
      lon: centroid[0],
      lat: centroid[1],
      rate: parseRate(row.rate),
      maxTimeMinutes: parseMaxTime(row.maxtime),
      smartMeter: (row.smartmeter || '').trim().toLowerCase() === 'yes',
      pbypZone: row.pbyp_zone || null,
      hoursRaw: row.operationh || null,
      hours, // array of {days:[0-6], start, end} in minutes-of-day, or null = unknown
    })
  }

  console.log(`\nParsed ${features.length} spaces.`)
  console.log(`  ${unparsedHours} had operating-hours text we couldn't parse (kept as "unknown").`)
  console.log(`  ${noStreetMatch} had no nearby street match.`)

  const streetCount = new Set(features.map((f) => f.street)).size
  console.log(`  ${streetCount} distinct streets.`)

  await writeFile(
    new URL('metered-parking.json', OUT_DIR),
    JSON.stringify({ generatedAt: new Date().toISOString(), spaces: features }),
  )
  console.log('\nWrote public/data/metered-parking.json')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
