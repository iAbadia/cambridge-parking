export interface HourRule {
  days: number[] // 0 = Sunday .. 6 = Saturday
  start: number // minutes after midnight, inclusive
  end: number // minutes after midnight, exclusive
}

export interface ParkingSpace {
  id: string | null
  street: string
  lon: number
  lat: number
  rate: number | null
  maxTimeMinutes: number | null
  smartMeter: boolean
  pbypZone: string | null
  hoursRaw: string | null
  hours: HourRule[] | null
}

export interface ParkingData {
  generatedAt: string
  spaces: ParkingSpace[]
}

export type SpaceStatus = 'free' | 'enforced' | 'unknown'

export function getStatus(space: ParkingSpace, day: number, minutes: number): SpaceStatus {
  if (!space.hours) return 'unknown'
  const enforced = space.hours.some(
    (rule) => rule.days.includes(day) && minutes >= rule.start && minutes < rule.end,
  )
  return enforced ? 'enforced' : 'free'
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

export function formatMaxTime(mins: number | null): string {
  if (mins === null) return 'no limit listed'
  if (mins % 60 === 0) return `${mins / 60} hr`
  return `${mins} min`
}
