// Which screen the person is on, for Vito's side panel: sent with each question (the server
// checks it again) and shown as a chip so the person knows what "this" means to Vito.

export type ScreenContext =
  | { kind: 'team_day'; date?: string }
  | { kind: 'member_day'; person: string; date?: string }
  | { kind: 'store'; store: string }
  | { kind: 'review' | 'assign' | 'directory' | 'reports' | 'issues' | 'map' }

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const SIMPLE: Record<string, ScreenContext['kind']> = {
  '/s/review': 'review', '/s/assign': 'assign', '/s/stores': 'directory', '/s/reports': 'reports', '/s/issues': 'issues', '/s/map': 'map',
}

/** The screen at a path (and its ?date), or null where Vito has nothing to add about it. */
export function screenContext(pathname: string, search: Record<string, unknown> = {}): ScreenContext | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  const date = typeof search.date === 'string' && DATE.test(search.date) ? search.date : undefined
  const day = path.match(new RegExp(`^/s/today/(${UUID})$`, 'i'))
  if (day?.[1]) return { kind: 'member_day', person: day[1].toLowerCase(), ...(date ? { date } : {}) }
  if (path === '/s/today') return { kind: 'team_day', ...(date ? { date } : {}) }
  const store = path.match(new RegExp(`^/(?:stores|s/clients)/(${UUID})$`, 'i'))
  if (store?.[1]) return { kind: 'store', store: store[1].toLowerCase() }
  const simple = SIMPLE[path]
  return simple ? ({ kind: simple } as ScreenContext) : null
}

const LABEL: Record<ScreenContext['kind'], string> = {
  team_day: 'Hoy en el equipo', member_day: 'Esta jornada', store: 'Este local', review: 'Revisión',
  assign: 'Asignar', directory: 'Directorio', reports: 'Reportes', issues: 'Novedades', map: 'Mapa de puntos',
}

/** What the chip says ("Esta jornada"). */
export const contextLabel = (c: ScreenContext) => LABEL[c.kind]

/** What an empty panel asks, by screen. */
export function contextPrompt(c: ScreenContext | null): string {
  switch (c?.kind) {
    case 'member_day': return '¿Qué querés saber de esta jornada?'
    case 'team_day': return '¿Qué querés saber del equipo en este día?'
    case 'store': return '¿Qué querés saber de este local?'
    case 'review': return '¿Te ayudo con lo que hay para revisar?'
    case 'directory': return '¿Qué querés saber del directorio?'
    case 'reports': return '¿Qué querés analizar de los resultados?'
    default: return '¿En qué te ayudo?'
  }
}
