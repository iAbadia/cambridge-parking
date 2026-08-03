import { useEffect, useState } from 'react'
import type { ParkingData, ParkingSpace } from '../lib/parking'

interface State {
  spaces: ParkingSpace[] | null
  generatedAt: string | null
  error: string | null
}

export function useParkingData(): State {
  const [state, setState] = useState<State>({ spaces: null, generatedAt: null, error: null })

  useEffect(() => {
    let cancelled = false
    fetch(`${import.meta.env.BASE_URL}data/metered-parking.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
        return res.json() as Promise<ParkingData>
      })
      .then((data) => {
        if (cancelled) return
        setState({ spaces: data.spaces, generatedAt: data.generatedAt, error: null })
      })
      .catch((err: Error) => {
        if (cancelled) return
        setState({ spaces: null, generatedAt: null, error: err.message })
      })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
