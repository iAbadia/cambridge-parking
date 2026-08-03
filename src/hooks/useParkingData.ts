import { useEffect, useState } from 'react'
import type { ParkingData, StreetSegment } from '../lib/parking'

interface State {
  segments: StreetSegment[] | null
  generatedAt: string | null
  error: string | null
}

export function useParkingData(): State {
  const [state, setState] = useState<State>({ segments: null, generatedAt: null, error: null })

  useEffect(() => {
    let cancelled = false
    fetch(`${import.meta.env.BASE_URL}data/street-parking.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
        return res.json() as Promise<ParkingData>
      })
      .then((data) => {
        if (cancelled) return
        setState({ segments: data.segments, generatedAt: data.generatedAt, error: null })
      })
      .catch((err: Error) => {
        if (cancelled) return
        setState({ segments: null, generatedAt: null, error: err.message })
      })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
