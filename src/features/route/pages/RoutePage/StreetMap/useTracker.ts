import { useCallback, useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import styles from './StreetMap.module.scss'

/** Someone followed live on the map: a supervisor watching an activador, or the activador themselves. */
export interface Tracked {
  name: string
  lat: number
  lng: number
  /** On the way to the next stop: drawn dashed from the dot to it. */
  ahead: [number, number] | null
  /** No news for a while: shown greyed. */
  stale: boolean
  /** "hace 2 min", for the label. */
  seen: string
}

const FOLLOW_ZOOM = 16

/**
 * Draws the person and their path, and follows them as they move, like a maps app: until
 * whoever watches drags the map; `center` starts following again. On one's own map (`self`)
 * it is the "you are here" dot, and it only follows once asked: the route is seen first.
 */
export function useTracker(map: maplibregl.Map | null, tracker: Tracked | null, self = false) {
  const marker = useRef<maplibregl.Marker | null>(null)
  const [following, setFollowing] = useState(!self)

  // The dashed line to the next stop, once per map. (No path walked: only where they are.)
  useEffect(() => {
    if (!map || map.getSource('ahead')) return
    // In the "in progress" blue, as the stop being worked on.
    const color = getComputedStyle(document.documentElement).getPropertyValue('--active').trim() || '#2f5bd3'
    map.addSource('ahead', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } } })
    map.addLayer({ id: 'ahead', type: 'line', source: 'ahead', layout: { 'line-cap': 'round' },
      paint: { 'line-color': color, 'line-width': 3, 'line-opacity': 0.6, 'line-dasharray': [1, 2] } })
  }, [map])

  // Moving the map by hand stops following (zooming does not).
  useEffect(() => {
    if (!map) return
    const stop = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setFollowing(false)
    }
    map.on('dragstart', stop)
    return () => {
      map.off('dragstart', stop)
    }
  }, [map])

  const where = tracker ? `${tracker.lng},${tracker.lat}` : ''
  useEffect(() => {
    if (!map) return
    if (!tracker) {
      marker.current?.remove()
      marker.current = null
      return
    }
    const ahead = map.getSource('ahead') as maplibregl.GeoJSONSource | undefined
    ahead?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: tracker.ahead ? [[tracker.lng, tracker.lat], tracker.ahead] : [] } })
    if (!marker.current) {
      const dot = document.createElement('span')
      dot.setAttribute('role', 'img')
      marker.current = new maplibregl.Marker({ element: dot }).setLngLat([tracker.lng, tracker.lat]).addTo(map)
    }
    const dot = marker.current.getElement()
    dot.className = [styles.tracker, self && styles.trackerSelf, tracker.stale && styles.trackerStale].filter(Boolean).join(' ')
    dot.textContent = self ? '' : tracker.name.slice(0, 1).toUpperCase()
    dot.setAttribute('aria-label', self ? `Tu ubicación, ${tracker.seen}` : `${tracker.name}, ${tracker.seen}`)
    marker.current.setLngLat([tracker.lng, tracker.lat])
    if (following) {
      // On the way: them and where they are headed; otherwise close up on them.
      if (tracker.ahead) map.fitBounds(new maplibregl.LngLatBounds([tracker.lng, tracker.lat], [tracker.lng, tracker.lat]).extend(tracker.ahead), { padding: { top: 56, right: 64, bottom: 104, left: 64 }, maxZoom: FOLLOW_ZOOM, duration: 800 })
      else map.easeTo({ center: [tracker.lng, tracker.lat], zoom: Math.max(map.getZoom(), FOLLOW_ZOOM), duration: 800 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `where` says what moved
  }, [map, where, tracker?.stale, tracker?.seen, tracker?.ahead?.join(), following])

  useEffect(() => () => {
    marker.current?.remove()
    marker.current = null
  }, [map])

  const center = useCallback(() => setFollowing(true), [])
  return { following, center }
}
