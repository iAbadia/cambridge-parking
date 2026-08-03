export interface HourRule {
  days: number[] // 0 = Sunday .. 6 = Saturday
  start: number // minutes after midnight, inclusive
  end: number // minutes after midnight, exclusive
}

export type SideStatusType = 'free' | 'none' | 'restricted' | 'conditional'

export interface SideInfo {
  side: 'left' | 'right' | 'both'
  statusType: SideStatusType
  condition?: string
  rule?: HourRule[]
  conditionalRaw?: string
  orientation?: string
  zone?: string
  maxstay?: string
  fee?: string
}

export interface StreetSegment {
  id: number
  name: string
  geometry: [number, number][]
  sides: SideInfo[]
}

export interface ParkingData {
  generatedAt: string
  segments: StreetSegment[]
}

export type SpaceStatus = 'free' | 'enforced' | 'unknown'

function getSideStatus(side: SideInfo, day: number, minutes: number): SpaceStatus {
  switch (side.statusType) {
    case 'free':
      return 'free'
    case 'none':
    case 'restricted':
      return 'enforced'
    case 'conditional': {
      const active = (side.rule || []).some((rule) => rule.days.includes(day) && minutes >= rule.start && minutes < rule.end)
      return active ? 'enforced' : 'free'
    }
    default:
      return 'unknown'
  }
}

// A segment is "free" if at least one side is free at the given day/time —
// you only need one place to park. Otherwise it's "enforced" if every side
// has a known restriction, or "unknown" if nothing interpretable was tagged.
export function getStatus(segment: StreetSegment, day: number, minutes: number): SpaceStatus {
  if (segment.sides.length === 0) return 'unknown'
  const statuses = segment.sides.map((side) => getSideStatus(side, day, minutes))
  if (statuses.includes('free')) return 'free'
  if (statuses.every((s) => s === 'unknown')) return 'unknown'
  return 'enforced'
}

export const DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const DAY_LABELS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function formatMinutes(minutes: number): string {
  const h24 = Math.floor(minutes / 60)
  const m = minutes % 60
  const period = h24 < 12 ? 'AM' : 'PM'
  let h12 = h24 % 12
  if (h12 === 0) h12 = 12
  return `${h12}:${m.toString().padStart(2, '0')} ${period}`
}

const SIDE_LABELS: Record<SideInfo['side'], string> = { left: 'Left side', right: 'Right side', both: 'Both sides' }

export function describeSide(side: SideInfo): string {
  switch (side.statusType) {
    case 'none':
      return `${SIDE_LABELS[side.side]}: no parking`
    case 'free':
      return `${SIDE_LABELS[side.side]}: parking allowed${side.orientation ? ` (${side.orientation.replace(/_/g, ' ')})` : ''}`
    case 'restricted':
      return `${SIDE_LABELS[side.side]}: ${side.condition || 'restricted'} only`
    case 'conditional':
      return `${SIDE_LABELS[side.side]}: ${side.condition || 'restricted'} — ${side.conditionalRaw?.split('@')[1]?.replace(/[()]/g, '').trim() ?? ''}`
    default:
      return SIDE_LABELS[side.side]
  }
}
