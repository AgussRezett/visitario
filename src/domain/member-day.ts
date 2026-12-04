import { formatHour, formatTime } from './dates'
import { isVisited, type WorkStatus } from './visit'

/** What the supervisor's read-only view of an activador's day needs from each stop. */
export interface DayStop {
  id: string
  workStatus: WorkStatus
  source: 'assigned' | 'added'
  addedByName: string | null
  /** Added by the activador whose day it is. */
  addedByMe: boolean
  arrivedAt: string | null
  finishedAt: string | null
  retryAfter: string | null
}

/** The stop the activador is at now, and the one that comes next in their order. */
export function dayFocus(stops: Pick<DayStop, 'id' | 'workStatus'>[]): { currentId: string | null; nextId: string | null } {
  const current = stops.find((s) => s.workStatus === 'in_progress') ?? null
  const next = stops.find((s) => s.workStatus === 'pending') ?? null
  return { currentId: current?.id ?? null, nextId: next?.id ?? null }
}

/** Who put the stop in the day, in the supervisor's words. */
export function stopOrigin(s: Pick<DayStop, 'source' | 'addedByName' | 'addedByMe'>, member: string): string {
  // Extra: it went into the day once the shift had started (by anyone). "Me" is the activador.
  const who = s.addedByMe ? member : s.addedByName
  const by = who ? `Agregada por ${who}` : 'Asignada'
  return s.source === 'added' ? `Extra · ${by}` : by
}

/** When something happened at the store, in a few words. */
export function stopTiming(s: Pick<DayStop, 'workStatus' | 'arrivedAt' | 'finishedAt' | 'retryAfter'>): string | null {
  if (s.workStatus === 'closed' && s.retryAfter) return `Vuelve ${formatHour(s.retryAfter)}`
  if (isVisited(s.workStatus) && s.finishedAt) return `Terminó ${formatTime(s.finishedAt)}`
  if (s.workStatus === 'in_progress' && s.arrivedAt) return `Llegó ${formatTime(s.arrivedAt)}`
  return null
}

/**
 * A stop the supervisor can hand to another activador: of this day (not an operativo's),
 * not started yet and without photos. The database checks the same.
 */
export function canMove(s: Pick<DayStop, 'workStatus' | 'arrivedAt'> & { workdayId: string; photos: readonly unknown[] }, workdayId: string): boolean {
  return s.workdayId === workdayId && s.workStatus === 'pending' && s.arrivedAt === null && s.photos.length === 0
}
