import { lazy, Suspense, useRef, useState } from 'react'
import { inZone } from '@/domain/route-plan'
import type { Visit } from '@/features/workday/api/queries'
import { ZoneControls } from '@/features/routeplan/components/ZoneControls'
import { LocalBoundary } from '@/features/errors/components/LocalBoundary'
import { placeName } from '../stop'
import styles from './RouteZone.module.scss'

// The map library is heavy: loaded with the map.
const PlanMap = lazy(() => import('@/features/routeplan/components/PlanMap/PlanMap'))

type LngLat = [number, number]

interface RouteZoneProps {
  /** The stores that can go in the route (with a location). */
  candidates: Visit[]
  /** Those unchecked. */
  left: string[]
  onLeft: (left: string[]) => void
}

/** The day's stores on a map, chosen ones highlighted; a zone drawn on it chooses those inside. */
export function RouteZone({ candidates, left, onLeft }: RouteZoneProps) {
  const [zone, setZone] = useState<LngLat[] | null>(null)
  const [drawing, setDrawing] = useState(false)
  // What was chosen before drawing: cancelling gives it back.
  const before = useRef<string[]>(left)
  const ring = zone && zone.length >= 3 ? zone : null
  const spots = candidates.map((v) => ({ id: v.id, lat: v.store.lat as number, lng: v.store.lng as number, label: placeName(v) }))

  /** With 3 corners or more, the stores inside are the ones chosen. */
  const mark = (next: LngLat[]) => {
    setZone(next)
    if (next.length >= 3) onLeft(spots.filter((s) => !inZone(s.lng, s.lat, next)).map((s) => s.id))
  }
  const inside = ring ? spots.filter((s) => inZone(s.lng, s.lat, ring)).length : null

  return (
    <div className={styles.zone}>
      <ZoneControls
        zone={zone} drawing={drawing} inside={inside}
        idle="Marcá una zona en el mapa para elegir solo los locales que quedan adentro."
        next="calculá el mejor orden"
        onDraw={() => { before.current = left; setZone([]); setDrawing(true) }}
        onUndo={() => mark(zone ? zone.slice(0, -1) : [])}
        onDone={() => setDrawing(false)}
        onClear={() => {
          // Cancelling a zone being drawn undoes it; removing a finished one keeps the stores chosen.
          if (drawing) onLeft(before.current)
          setZone(null)
          setDrawing(false)
        }}
      />
      <LocalBoundary what="el mapa"><Suspense fallback={<div className={styles.loading} aria-hidden />}>
        <PlanMap
          candidates={spots.map((s) => ({ ...s, inside: !left.includes(s.id) }))}
          stops={[]} line={null}
          zone={zone && zone.length ? zone : null} drawing={drawing}
          onDrawPoint={(p) => mark([...(zone ?? []), p])}
          frameKey={String(candidates.length)}
          name="Mapa de los locales del día"
        />
      </Suspense></LocalBoundary>
    </div>
  )
}
