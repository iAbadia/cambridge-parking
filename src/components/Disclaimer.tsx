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
          Cambridge (UK) doesn't publish on-street parking restrictions as open data, so this uses OpenStreetMap's
          community-tagged parking data instead. Coverage is incomplete and will grow over time as more streets
          get surveyed and tagged — right now only around 230 street sides across ~116 streets have any
          information at all, and only a couple have an actual day/time-conditional rule (most sides are simply
          "always allowed" or "never allowed"). Streets with no tagged data don't appear at all. Always check
          posted signage.
        </p>
      )}
    </div>
  )
}
