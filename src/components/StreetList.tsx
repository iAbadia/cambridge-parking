import { useMemo, useState } from 'react'
import { getStatus, type ParkingSpace } from '../lib/parking'

interface StreetSummary {
  street: string
  spaces: ParkingSpace[]
  free: number
  enforced: number
  unknown: number
}

interface StreetListProps {
  spaces: ParkingSpace[]
  day: number
  minutes: number
  onSelectStreet: (spaces: ParkingSpace[]) => void
}

type SortMode = 'most-free' | 'name'

export default function StreetList({ spaces, day, minutes, onSelectStreet }: StreetListProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortMode>('most-free')

  const summaries = useMemo(() => {
    const byStreet = new Map<string, ParkingSpace[]>()
    for (const space of spaces) {
      const list = byStreet.get(space.street)
      if (list) list.push(space)
      else byStreet.set(space.street, [space])
    }

    const result: StreetSummary[] = []
    for (const [street, list] of byStreet) {
      let free = 0
      let enforced = 0
      let unknown = 0
      for (const space of list) {
        const status = getStatus(space, day, minutes)
        if (status === 'free') free++
        else if (status === 'enforced') enforced++
        else unknown++
      }
      result.push({ street, spaces: list, free, enforced, unknown })
    }
    return result
  }, [spaces, day, minutes])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? summaries.filter((s) => s.street.toLowerCase().includes(q)) : summaries
    const sorted = [...list]
    if (sort === 'most-free') {
      sorted.sort((a, b) => b.free / b.spaces.length - a.free / a.spaces.length || b.free - a.free)
    } else {
      sorted.sort((a, b) => a.street.localeCompare(b.street))
    }
    return sorted
  }, [summaries, query, sort])

  return (
    <div className="pointer-events-auto flex h-full w-80 flex-col bg-white/95 shadow-lg backdrop-blur">
      <div className="border-b border-neutral-200 p-3">
        <input
          type="text"
          placeholder="Search streets…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-md border border-neutral-200 px-3 py-1.5 text-sm"
        />
        <div className="mt-2 flex gap-1 text-xs">
          <button
            onClick={() => setSort('most-free')}
            className={`rounded px-2 py-1 font-medium ${sort === 'most-free' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'}`}
          >
            Most free first
          </button>
          <button
            onClick={() => setSort('name')}
            className={`rounded px-2 py-1 font-medium ${sort === 'name' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'}`}
          >
            A–Z
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && <div className="p-4 text-sm text-neutral-500">No streets match “{query}”.</div>}
        {filtered.map((s) => {
          const total = s.spaces.length
          const pct = total ? (s.free / total) * 100 : 0
          return (
            <button
              key={s.street}
              onClick={() => onSelectStreet(s.spaces)}
              className="block w-full border-b border-neutral-100 px-3 py-2 text-left hover:bg-neutral-50"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-neutral-900">{s.street}</span>
                <span className="text-xs text-neutral-500">
                  {s.free}/{total} free
                </span>
              </div>
              <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-neutral-100">
                <div style={{ width: `${pct}%` }} className="bg-emerald-500" />
                <div style={{ width: `${(s.enforced / total) * 100}%` }} className="bg-red-500" />
                <div style={{ width: `${(s.unknown / total) * 100}%` }} className="bg-neutral-300" />
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
