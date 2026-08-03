import { useState } from 'react'

export default function Disclaimer() {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="pointer-events-auto max-w-md rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-lg">
      <button onClick={() => setExpanded((v) => !v)} className="font-semibold underline decoration-dotted">
        {expanded ? 'Hide' : 'What this does (and doesn’t) cover'}
      </button>
      {expanded && (
        <p className="mt-1.5 leading-relaxed">
          Shows only the ~3,300 city-metered parking spaces, using the City of Cambridge's published meter
          enforcement hours. "Free" means no payment/time-limit is in effect at the selected time — it does not
          check resident-permit-only streets, street cleaning, or other signage, since the city doesn't publish
          that as structured data. When a meter's hours weren't specified with a day range, we assume Mon–Sat
          enforcement (Sunday free), matching every day-qualified example in the source data. Always check
          posted signage.
        </p>
      )}
    </div>
  )
}
