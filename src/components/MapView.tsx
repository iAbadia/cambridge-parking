import { useEffect, useRef } from 'react'
import { Map as MapLibreMap, NavigationControl, GeolocateControl, ScaleControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

const CAMBRIDGE_CENTER: [number, number] = [-71.1094, 42.377]
const CAMBRIDGE_BOUNDS: [[number, number], [number, number]] = [
  [-71.19, 42.33],
  [-71.02, 42.44],
]

const BASEMAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json'

interface MapViewProps {
  onMapReady: (map: MapLibreMap) => void
}

export default function MapView({ onMapReady }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new MapLibreMap({
      container: containerRef.current,
      style: BASEMAP_STYLE,
      center: CAMBRIDGE_CENTER,
      zoom: 14,
      minZoom: 12,
      maxZoom: 19,
      maxBounds: CAMBRIDGE_BOUNDS,
      attributionControl: { compact: true },
    })

    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right')
    map.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-left')

    map.on('load', () => {
      mapRef.current = map
      onMapReady(map)
    })

    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
}
