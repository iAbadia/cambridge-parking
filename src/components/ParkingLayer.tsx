import { useEffect, useMemo, useRef } from 'react'
import type { GeoJSONSource, Map as MapLibreMap, MapGeoJSONFeature } from 'maplibre-gl'
import { Popup } from 'maplibre-gl'
import { describeSide, getStatus, type StreetSegment } from '../lib/parking'

const SOURCE_ID = 'parking-segments'
const LAYER_ID = 'parking-segments-lines'

const STATUS_COLORS: Record<string, string> = {
  free: '#16a34a',
  enforced: '#dc2626',
  unknown: '#9ca3af',
}

interface ParkingLayerProps {
  map: MapLibreMap
  segments: StreetSegment[]
  day: number
  minutes: number
}

function toFeatureCollection(segments: StreetSegment[]) {
  return {
    type: 'FeatureCollection' as const,
    features: segments.map((s, i) => ({
      type: 'Feature' as const,
      id: i,
      properties: { idx: i, name: s.name },
      geometry: { type: 'LineString' as const, coordinates: s.geometry },
    })),
  }
}

export default function ParkingLayer({ map, segments, day, minutes }: ParkingLayerProps) {
  const popupRef = useRef<Popup | null>(null)
  const geojson = useMemo(() => toFeatureCollection(segments), [segments])

  // Add the source/layer once per map instance.
  useEffect(() => {
    if (map.getSource(SOURCE_ID)) return

    map.addSource(SOURCE_ID, { type: 'geojson', data: geojson, promoteId: 'idx' })

    map.addLayer({
      id: LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 4, 19, 8],
        'line-color': [
          'match',
          ['feature-state', 'status'],
          'free',
          STATUS_COLORS.free,
          'enforced',
          STATUS_COLORS.enforced,
          STATUS_COLORS.unknown,
        ],
        'line-opacity': 0.85,
      },
    })

    map.on('mouseenter', LAYER_ID, () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', LAYER_ID, () => {
      map.getCanvas().style.cursor = ''
    })

    map.on('click', LAYER_ID, (e) => {
      const feature = e.features?.[0] as MapGeoJSONFeature | undefined
      if (!feature) return
      const idx = feature.properties?.idx as number
      const segment = segments[idx]
      const status = getStatus(segment, day, minutes)
      const statusLabel = status === 'free' ? 'Free right now' : status === 'enforced' ? 'Restricted now' : 'Unknown'
      const statusColor = STATUS_COLORS[status]
      const sidesHtml = segment.sides.map((side) => `<li>${escapeHtml(describeSide(side))}</li>`).join('')

      popupRef.current?.remove()
      const popup = new Popup({ closeButton: true, offset: 10 })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:inherit;padding:12px 14px;min-width:220px">
            <div style="font-weight:600;font-size:14px;margin-bottom:4px">${escapeHtml(segment.name)}</div>
            <div style="display:inline-block;font-size:12px;font-weight:600;color:#fff;background:${statusColor};padding:2px 8px;border-radius:999px;margin-bottom:8px">${statusLabel}</div>
            <ul style="margin:0;padding-left:16px;font-size:13px;color:#374151;line-height:1.6">${sidesHtml}</ul>
          </div>`,
        )
        .addTo(map)
      popupRef.current = popup
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])

  // Keep the source data in sync if segments ever changes identity.
  useEffect(() => {
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
    source?.setData(geojson)
  }, [map, geojson])

  // Recompute per-feature status whenever the selected day/time changes.
  useEffect(() => {
    segments.forEach((segment, idx) => {
      const status = getStatus(segment, day, minutes)
      map.setFeatureState({ source: SOURCE_ID, id: idx }, { status })
    })
  }, [map, segments, day, minutes])

  return null
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
