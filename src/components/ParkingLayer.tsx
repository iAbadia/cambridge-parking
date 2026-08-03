import { useEffect, useMemo, useRef } from 'react'
import type { GeoJSONSource, Map as MapLibreMap, MapGeoJSONFeature } from 'maplibre-gl'
import { Popup } from 'maplibre-gl'
import { formatMaxTime, getStatus, type ParkingSpace } from '../lib/parking'

const SOURCE_ID = 'parking-spaces'
const LAYER_ID = 'parking-spaces-circles'

const STATUS_COLORS: Record<string, string> = {
  free: '#16a34a',
  enforced: '#dc2626',
  unknown: '#9ca3af',
}

interface ParkingLayerProps {
  map: MapLibreMap
  spaces: ParkingSpace[]
  day: number
  minutes: number
}

function toFeatureCollection(spaces: ParkingSpace[]) {
  return {
    type: 'FeatureCollection' as const,
    features: spaces.map((s, i) => ({
      type: 'Feature' as const,
      id: i,
      properties: {
        idx: i,
        id: s.id,
        street: s.street,
        rate: s.rate,
        maxTimeMinutes: s.maxTimeMinutes,
        smartMeter: s.smartMeter,
        hoursRaw: s.hoursRaw,
      },
      geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
    })),
  }
}

export default function ParkingLayer({ map, spaces, day, minutes }: ParkingLayerProps) {
  const popupRef = useRef<Popup | null>(null)
  const geojson = useMemo(() => toFeatureCollection(spaces), [spaces])

  // Add the source/layer once per map instance.
  useEffect(() => {
    if (map.getSource(SOURCE_ID)) return

    map.addSource(SOURCE_ID, { type: 'geojson', data: geojson, promoteId: 'idx' })

    map.addLayer({
      id: LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 5, 19, 9],
        'circle-color': [
          'match',
          ['feature-state', 'status'],
          'free',
          STATUS_COLORS.free,
          'enforced',
          STATUS_COLORS.enforced,
          STATUS_COLORS.unknown,
        ],
        'circle-stroke-width': 1,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-opacity': 0.8,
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
      const p = feature.properties as Record<string, unknown>
      const idx = p.idx as number
      const space = spaces[idx]
      const status = getStatus(space, day, minutes)
      const statusLabel = status === 'free' ? 'Free right now' : status === 'enforced' ? 'Paid / enforced now' : 'Hours unknown'
      const statusColor = STATUS_COLORS[status]

      const [lon, lat] = (feature.geometry as { type: 'Point'; coordinates: [number, number] }).coordinates

      popupRef.current?.remove()
      const popup = new Popup({ closeButton: true, offset: 10 })
        .setLngLat([lon, lat])
        .setHTML(
          `<div style="font-family:inherit;padding:12px 14px;min-width:200px">
            <div style="font-weight:600;font-size:14px;margin-bottom:4px">${escapeHtml(space.street)}</div>
            <div style="display:inline-block;font-size:12px;font-weight:600;color:#fff;background:${statusColor};padding:2px 8px;border-radius:999px;margin-bottom:8px">${statusLabel}</div>
            <div style="font-size:13px;color:#374151;line-height:1.5">
              ${space.rate !== null ? `Rate: $${space.rate.toFixed(2)}/hr<br/>` : ''}
              Max stay: ${formatMaxTime(space.maxTimeMinutes)}<br/>
              Enforced: ${space.hoursRaw ? escapeHtml(space.hoursRaw) : 'unknown'}
              ${space.smartMeter ? '<br/>Smart meter (pay by app/card)' : ''}
            </div>
          </div>`,
        )
        .addTo(map)
      popupRef.current = popup
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])

  // Keep the source data in sync if spaces ever changes identity.
  useEffect(() => {
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
    source?.setData(geojson)
  }, [map, geojson])

  // Recompute per-feature status whenever the selected day/time changes.
  useEffect(() => {
    spaces.forEach((space, idx) => {
      const status = getStatus(space, day, minutes)
      map.setFeatureState({ source: SOURCE_ID, id: idx }, { status })
    })
  }, [map, spaces, day, minutes])

  return null
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
