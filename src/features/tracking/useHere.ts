import { useEffect, useState } from 'react'
import type { Fix } from '@/domain/tracking'

/**
 * Where this phone is now, while a screen shows it on a map (the activador's own route).
 * Nothing while `on` is false, without permission or without location.
 */
export function useHere(on: boolean): Fix | null {
  const [here, setHere] = useState<Fix | null>(null)
  useEffect(() => {
    if (!on || !('geolocation' in navigator)) return
    const watch = navigator.geolocation.watchPosition(
      (p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: Date.now() }),
      () => null, // denied or no signal: no dot, the map works the same
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    )
    return () => navigator.geolocation.clearWatch(watch)
  }, [on])
  return here
}
