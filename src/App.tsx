import { useCallback, useEffect, useState } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import MapView from './components/MapView'
import MapErrorBoundary from './components/MapErrorBoundary'
import ParkingLayer from './components/ParkingLayer'
import TimeControls from './components/TimeControls'
import StreetList from './components/StreetList'
import Legend from './components/Legend'
import Disclaimer from './components/Disclaimer'
import { useParkingData } from './hooks/useParkingData'
import type { StreetSegment } from './lib/parking'

function nowDay(): number {
  return new Date().getDay()
}

function nowMinutes(): number {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function App() {
  const { segments, generatedAt, error } = useParkingData()
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [day, setDay] = useState(nowDay)
  const [minutes, setMinutes] = useState(nowMinutes)
  const [live, setLive] = useState(true)

  useEffect(() => {
    if (!live) return
    const id = setInterval(() => {
      setDay(nowDay())
      setMinutes(nowMinutes())
    }, 30_000)
    return () => clearInterval(id)
  }, [live])

  const onMapReady = useCallback((m: MapLibreMap) => setMap(m), [])

  const handleSetDay = useCallback((d: number) => {
    setLive(false)
    setDay(d)
  }, [])

  const handleSetMinutes = useCallback((m: number) => {
    setLive(false)
    setMinutes(m)
  }, [])

  const handleNow = useCallback(() => {
    setLive(true)
    setDay(nowDay())
    setMinutes(nowMinutes())
  }, [])

  const handleSelectStreet = useCallback(
    (streetSegments: StreetSegment[]) => {
      if (!map || streetSegments.length === 0) return
      const lons = streetSegments.flatMap((s) => s.geometry.map((pt) => pt[0]))
      const lats = streetSegments.flatMap((s) => s.geometry.map((pt) => pt[1]))
      map.fitBounds(
        [
          [Math.min(...lons), Math.min(...lats)],
          [Math.max(...lons), Math.max(...lats)],
        ],
        { padding: { top: 80, bottom: 80, left: 340, right: 80 }, maxZoom: 18, duration: 600 },
      )
    },
    [map],
  )

  return (
    <div className="relative h-screen w-screen bg-neutral-100">
      <MapErrorBoundary>
        <MapView onMapReady={onMapReady} />
        {map && segments && <ParkingLayer map={map} segments={segments} day={day} minutes={minutes} />}
      </MapErrorBoundary>

      <div className="pointer-events-none absolute inset-0 flex">
        {segments && <StreetList segments={segments} day={day} minutes={minutes} onSelectStreet={handleSelectStreet} />}

        <div className="pointer-events-none flex flex-1 flex-col justify-between p-4">
          <div className="flex flex-col items-start gap-3">
            <div className="pointer-events-auto rounded-xl bg-white/95 px-4 py-2 shadow-lg backdrop-blur">
              <h1 className="text-lg font-bold leading-tight text-neutral-900">Cambridge Free Parking</h1>
              <p className="text-xs text-neutral-500">
                Cambridge, UK · on-street parking from OpenStreetMap
                {generatedAt ? ` · refreshed ${new Date(generatedAt).toLocaleDateString()}` : ''}
              </p>
            </div>
            <TimeControls day={day} minutes={minutes} live={live} onSetDay={handleSetDay} onSetMinutes={handleSetMinutes} onNow={handleNow} />
            <Disclaimer />
          </div>

          <div className="flex justify-end">
            <Legend />
          </div>
        </div>
      </div>

      {!segments && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-lg bg-white/95 px-4 py-2 text-sm text-neutral-600 shadow-lg">Loading parking data…</div>
        </div>
      )}

      {error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700 shadow-lg">Couldn't load parking data: {error}</div>
        </div>
      )}
    </div>
  )
}

export default App
