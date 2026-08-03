// Builds public/data/street-parking.json from OpenStreetMap, via the
// Overpass API, using the `parking:*` tagging scheme
// (https://wiki.openstreetmap.org/wiki/Key:parking:condition) that OSM
// contributors use to record on-street parking rules per side of a street.
//
// Cambridge, UK has no usable open-data source for on-street parking
// restrictions: the council's official portal (Cambridgeshire Insight) is
// unreachable, and its one relevant dataset was a stale 2014 space-count
// CSV anyway. OSM tagging is real but sparse (~230 tagged way-sides across
// ~117 streets as of writing) and inconsistent in detail — most sides just
// say parking is or isn't allowed, with only a handful carrying an actual
// day/time-conditional rule. That's the honest ceiling right now. Because
// it's community-maintained, coverage should improve as this refreshes
// over time.
//
// Run with: npm run fetch-data
import { writeFile, mkdir } from 'node:fs/promises'

const OUT_DIR = new URL('../public/data/', import.meta.url)
// Bounding box around Cambridge, UK (south, west, north, east), with a
// buffer to comfortably cover the built-up area including Trumpington,
// Cherry Hinton, and Chesterton.
const BBOX = '52.13,0.05,52.25,0.20'

const OVERPASS_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']

const QUERY = `
[out:json][timeout:60];
(
  way["parking:condition:both"](${BBOX});
  way["parking:condition:left"](${BBOX});
  way["parking:condition:right"](${BBOX});
  way["parking:lane:both"](${BBOX});
  way["parking:lane:left"](${BBOX});
  way["parking:lane:right"](${BBOX});
  way["parking:both"](${BBOX});
  way["parking:left"](${BBOX});
  way["parking:right"](${BBOX});
);
out tags geom;
`

async function fetchOverpass() {
  let lastErr
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: new URLSearchParams({ data: QUERY }),
      })
      const text = await res.text()
      if (!res.ok || text.trimStart().startsWith('<')) {
        throw new Error(`Overpass error from ${endpoint}: ${text.slice(0, 200)}`)
      }
      return JSON.parse(text)
    } catch (err) {
      console.warn(`  ${endpoint} failed: ${err.message}`)
      lastErr = err
    }
  }
  throw lastErr
}

// --- Tag interpretation ----------------------------------------------------
//
// Per side (left/right/both), a segment can carry: a base `parking:<side>`
// existence value (lane/no/street_side/separate/yes/parallel/on_kerb/...), a
// more specific `parking:condition:<side>` (no_parking/no_stopping/
// residents/customers/...), and occasionally `parking:<side>:access:
// conditional`, an opening_hours-style rule like "private @ (Mo-Su
// 11:00-14:00)" saying the restrictive condition only applies in that
// window (implicitly free outside it).

const NO_PARKING_VALUES = new Set(['no', 'no_parking', 'no_stopping'])
const RESTRICTED_CONDITION_VALUES = new Set(['residents', 'customers', 'permit', 'private', 'disabled', 'employees'])
const FREE_PRESENCE_VALUES = new Set(['lane', 'half_on_kerb', 'on_kerb', 'street_side', 'separate', 'yes', 'parallel', 'diagonal', 'perpendicular'])

const DAY_CODES = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 }
const DAY_ORDER = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function expandDayRange(startCode, endCode) {
  const start = DAY_CODES[startCode]
  const end = DAY_CODES[endCode]
  if (start === undefined || end === undefined) return null
  const days = []
  let i = start
  for (;;) {
    days.push(i)
    if (i === end) break
    i = (i + 1) % 7
    if (days.length > 7) return null
  }
  return days
}

function parseDayList(dayPart) {
  const days = new Set()
  for (const token of dayPart.split(',')) {
    const rangeMatch = token.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)-(Mo|Tu|We|Th|Fr|Sa|Su)$/)
    if (rangeMatch) {
      const expanded = expandDayRange(rangeMatch[1], rangeMatch[2])
      if (!expanded) return null
      expanded.forEach((d) => days.add(d))
      continue
    }
    if (DAY_CODES[token] !== undefined) {
      days.add(DAY_CODES[token])
      continue
    }
    return null // unrecognized token: bail, caller treats whole rule as unparseable
  }
  return [...days].sort()
}

// Parses a (simplified) subset of OSM opening_hours syntax: one or more
// "<days> HH:MM-HH:MM" clauses separated by ';'. Good enough for the rules
// actually in use today; anything fancier (holidays, "PH", nested
// exceptions) is left as unparsed rather than guessed at.
function parseOpeningHoursRule(text) {
  const clauses = text.split(';').map((c) => c.trim()).filter(Boolean)
  const rules = []
  const dayToken = '(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*'
  const re = new RegExp(`^(${dayToken})\\s+(\\d{1,2}):(\\d{2})-(\\d{1,2}):(\\d{2})$`)
  for (const clause of clauses) {
    const m = clause.match(re)
    if (!m) return null
    const days = parseDayList(m[1])
    if (!days) return null
    const start = parseInt(m[2], 10) * 60 + parseInt(m[3], 10)
    const end = parseInt(m[4], 10) * 60 + parseInt(m[5], 10)
    rules.push({ days, start, end })
  }
  return rules.length ? rules : null
}

// `"private @ (Mo-Su 11:00-14:00)"` -> the opening_hours part inside the parens.
function extractConditionalRule(raw) {
  const m = raw.match(/@\s*\(([^)]+)\)/)
  if (!m) return null
  return parseOpeningHoursRule(m[1].trim())
}

function interpretSide(tags, side) {
  const base = tags[`parking:${side}`]
  const condition = tags[`parking:condition:${side}`]
  const lane = tags[`parking:lane:${side}`]
  const extra = {
    zone: tags[`parking:${side}:zone`],
    maxstay: tags[`parking:${side}:maxstay`],
    fee: tags[`parking:${side}:fee`],
  }

  const flatValues = [base, condition, lane].filter(Boolean)
  if (flatValues.some((v) => NO_PARKING_VALUES.has(v))) {
    return { side, statusType: 'none' }
  }

  // A conditional access rule (e.g. "private @ (Mo-Su 11:00-14:00)") is the
  // most specific thing a side can carry, and can appear whether or not
  // `parking:condition:<side>` is separately set — some contributors encode
  // the restriction only via `parking:<side>:access(:conditional)`. Check
  // for it before falling back to the coarser condition/presence values.
  const conditionalRaw = tags[`parking:${side}:access:conditional`]
  if (conditionalRaw) {
    const rule = extractConditionalRule(conditionalRaw)
    if (rule) {
      const label = conditionalRaw.split('@')[0].trim()
      return { side, statusType: 'conditional', condition: label || condition, rule, conditionalRaw, ...extra }
    }
  }

  if (condition && RESTRICTED_CONDITION_VALUES.has(condition)) {
    return { side, statusType: 'restricted', condition, ...extra }
  }

  if (flatValues.some((v) => FREE_PRESENCE_VALUES.has(v))) {
    return { side, statusType: 'free', orientation: tags[`parking:${side}:orientation`] || lane, ...extra }
  }

  return null // nothing interpretable for this side
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })

  console.log('Querying Overpass for Cambridge, UK on-street parking tags...')
  const data = await fetchOverpass()
  const ways = data.elements.filter((e) => e.type === 'way' && e.geometry)
  console.log(`  ${ways.length} tagged ways`)

  const segments = []
  let skippedNoSides = 0
  for (const way of ways) {
    const tags = way.tags || {}
    const name = (tags.name || '').trim()
    if (!name) continue

    const sides = ['left', 'right', 'both']
      .map((side) => interpretSide(tags, side))
      .filter(Boolean)

    if (sides.length === 0) {
      skippedNoSides++
      continue
    }

    segments.push({
      id: way.id,
      name,
      geometry: way.geometry.map((pt) => [pt.lon, pt.lat]),
      sides,
    })
  }

  const streetCount = new Set(segments.map((s) => s.name)).size
  const conditionalCount = segments.filter((s) => s.sides.some((sd) => sd.statusType === 'conditional')).length

  console.log(`\nBuilt ${segments.length} segments across ${streetCount} streets.`)
  console.log(`  ${conditionalCount} segments have a real day/time-conditional rule.`)
  console.log(`  ${skippedNoSides} tagged ways had no interpretable side and were skipped.`)

  await writeFile(
    new URL('street-parking.json', OUT_DIR),
    JSON.stringify({ generatedAt: new Date().toISOString(), segments }),
  )
  console.log('\nWrote public/data/street-parking.json')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
