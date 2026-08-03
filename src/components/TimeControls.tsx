import { DAY_LABELS_SHORT, formatMinutes } from '../lib/parking'

interface TimeControlsProps {
  day: number
  minutes: number
  live: boolean
  onSetDay: (day: number) => void
  onSetMinutes: (minutes: number) => void
  onNow: () => void
}

export default function TimeControls({ day, minutes, live, onSetDay, onSetMinutes, onNow }: TimeControlsProps) {
  const hh = Math.floor(minutes / 60)
    .toString()
    .padStart(2, '0')
  const mm = (minutes % 60).toString().padStart(2, '0')

  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
      <div className="flex gap-1">
        {DAY_LABELS_SHORT.map((label, idx) => (
          <button
            key={label}
            onClick={() => onSetDay(idx)}
            className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
              idx === day ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <input
        type="time"
        value={`${hh}:${mm}`}
        onChange={(e) => {
          const [h, m] = e.target.value.split(':').map(Number)
          if (!Number.isNaN(h) && !Number.isNaN(m)) onSetMinutes(h * 60 + m)
        }}
        className="rounded-md border border-neutral-200 px-2 py-1 text-sm"
      />

      <button
        onClick={onNow}
        className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
          live ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
        }`}
      >
        {live ? `● Now — ${formatMinutes(minutes)}` : 'Jump to now'}
      </button>
    </div>
  )
}
