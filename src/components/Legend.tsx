export default function Legend() {
  return (
    <div className="pointer-events-auto rounded-lg bg-white/95 px-3 py-2 text-xs text-neutral-700 shadow-lg backdrop-blur">
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Free right now
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Paid / enforced
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-400" /> Hours unknown
      </div>
    </div>
  )
}
