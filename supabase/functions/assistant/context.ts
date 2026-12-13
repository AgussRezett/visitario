// Where the person is in Visitario when they ask (the side panel sends it): so "¿cómo viene?"
// on Diego's day means Diego's day. Checked here, never trusted as it comes: a known screen,
// real ids and dates, nothing else. Its ids are for the tools only (the prompt says so).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/

export type ScreenContext =
  | { kind: 'team_day'; date: string | null }
  | { kind: 'member_day'; person: string; date: string | null }
  | { kind: 'store'; store: string }
  | { kind: 'review' | 'assign' | 'directory' | 'reports' | 'issues' | 'map' }

const SIMPLE = ['review', 'assign', 'directory', 'reports', 'issues', 'map'] as const

export function parseContext(raw: unknown): ScreenContext | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const c = raw as Record<string, unknown>
  const date = typeof c.date === 'string' && DATE.test(c.date) ? c.date : null
  const id = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null)
  switch (c.kind) {
    case 'team_day':
      return { kind: 'team_day', date }
    case 'member_day': {
      const person = id(c.person)
      return person ? { kind: 'member_day', person, date } : null
    }
    case 'store': {
      const store = id(c.store)
      return store ? { kind: 'store', store } : null
    }
    default:
      return (SIMPLE as readonly unknown[]).includes(c.kind) ? { kind: c.kind as (typeof SIMPLE)[number] } : null
  }
}

const SCREEN: Record<(typeof SIMPLE)[number], string> = {
  review: 'la pantalla Revisión (las visitas por revisar)',
  assign: 'la pantalla Asignar (armar las jornadas)',
  directory: 'el Directorio de locales',
  reports: 'los Reportes',
  issues: 'las Novedades de los locales',
  map: 'el Mapa de puntos',
}

/** One line for the prompt: what the person is looking at, with the ids the tools need. */
export function describeContext(c: ScreenContext, today: string): string {
  switch (c.kind) {
    case 'team_day':
      return `Está mirando cómo viene el equipo el día ${c.date ?? today}. "Hoy", "el equipo" o "cómo viene" se refieren a ese día.`
    case 'member_day':
      return `Está mirando la jornada de un activador (persona_id ${c.person}) del día ${c.date ?? today}. "Esta jornada", "él", "ella" o "cómo viene" se refieren a esa persona y ese día: usá ese persona_id sin preguntar quién es.`
    case 'store':
      return `Está mirando la ficha de un local (local_id ${c.store}). "Este local" o "acá" se refieren a ese: usá ese local_id.`
    default:
      return `Está mirando ${SCREEN[c.kind]}.`
  }
}
