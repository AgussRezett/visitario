import { useQuery } from '@tanstack/react-query'
import type { TravelMode } from '@/domain/route'
import type { Visit } from '@/features/workday/api/queries'
import { savedRouteQuery, streetRoute } from './api'

/** Stores the route service draws by streets at once. */
const MAX_STREET_STOPS = 25

/**
 * The path by streets for a day in the order it has (a supervisor watching it): the line
 * the activador saved when it is for these very stops in this order; otherwise that order
 * drawn by streets once, and kept. null while there is none: the map joins the stops straight.
 */
export function useDayLine(workdayId: string, stops: readonly Visit[]): { line: [number, number][] | null; mode: TravelMode } {
  const located = stops.filter((v) => v.store.lat !== null && v.store.lng !== null)
  const ids = located.map((v) => v.id)
  const saved = useQuery({ ...savedRouteQuery(workdayId), enabled: Boolean(workdayId) })
  const mode: TravelMode = saved.data?.mode ?? 'walking'
  const own = saved.data?.line?.length && saved.data.ids.join() === ids.join() ? saved.data.line : null
  const where = located.map((v) => `${v.id}:${v.store.lat},${v.store.lng}`).join('|')
  const drawn = useQuery({
    queryKey: ['route', 'street', mode, where] as const,
    enabled: !own && saved.isFetched && ids.length >= 2 && ids.length <= MAX_STREET_STOPS,
    staleTime: Infinity,
    gcTime: 24 * 60 * 60_000,
    queryFn: async () => {
      const route = await streetRoute({
        stops: located.map((v) => ({ id: v.id, location: { lat: v.store.lat as number, lng: v.store.lng as number } })),
        mode,
        fixed: true,
      })
      return route?.line.length ? route.line : null
    },
  })
  return { line: own ?? drawn.data ?? null, mode }
}
