// Small rules behind Vito's screen: how it greets, how it says what it looked at, and how the
// conversations are grouped. Words for people: never the names of its tools.

/** "Buen día" until 13, "Buenas tardes" until 20, then "Buenas noches" (Argentina's hour). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 13) return 'Buen día'
  if (hour >= 13 && hour < 20) return 'Buenas tardes'
  return 'Buenas noches'
}

// What each lookup was, said as a person would ("revisé el directorio").
const LOOKED_AT: Record<string, string> = {
  equipo_del_dia: 'el día del equipo',
  personas: 'el equipo',
  jornada_de_activador: 'una jornada',
  visitas_para_revisar: 'las visitas por revisar',
  buscar_locales: 'el directorio',
  historial_local: 'el historial de un local',
  locales_sin_visitar: 'los locales sin visitar',
  resumen_directorio: 'el directorio completo',
  resultados_por_activador: 'los resultados del equipo',
  vendedores: 'los vendedores',
  pedidos_de_activacion: 'los pedidos de activación',
  novedades: 'las novedades',
}

/** "Revisó el directorio y los resultados del equipo": the lookups that worked, once each. */
export function lookedAt(tools: { name: string; ok: boolean }[] | null | undefined): string | null {
  const seen = [...new Set((tools ?? []).filter((t) => t.ok).map((t) => LOOKED_AT[t.name]).filter((s): s is string => Boolean(s)))]
  if (!seen.length) return null
  const list = seen.length === 1 ? seen[0] : `${seen.slice(0, -1).join(', ')} y ${seen.at(-1)}`
  return `Revisó ${list}`
}

export type When = 'Hoy' | 'Ayer' | 'Esta semana' | 'Antes'

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)

/** Conversations in groups by their last message, newest first (dates as YYYY-MM-DD). */
export function groupByWhen<T extends { day: string }>(items: T[], today: string): { when: When; items: T[] }[] {
  const groups = new Map<When, T[]>()
  for (const item of items) {
    const d = daysBetween(item.day, today)
    const when: When = d <= 0 ? 'Hoy' : d === 1 ? 'Ayer' : d < 7 ? 'Esta semana' : 'Antes'
    groups.set(when, [...(groups.get(when) ?? []), item])
  }
  return (['Hoy', 'Ayer', 'Esta semana', 'Antes'] as When[]).filter((w) => groups.has(w)).map((when) => ({ when, items: groups.get(when) ?? [] }))
}

// The screen a lookup is about, as a button under the answer ("Ir a Revisión").
const ACTION: Record<string, string> = {
  equipo_del_dia: 'Ver el equipo en Hoy',
  jornada_de_activador: 'Abrir la jornada',
  visitas_para_revisar: 'Ir a Revisión',
  historial_local: 'Abrir el local',
  locales_sin_visitar: 'Asignarlos en Asignar',
  resumen_directorio: 'Abrir el directorio',
  resultados_por_activador: 'Ver Reportes',
  pedidos_de_activacion: 'Agendar en Asignar',
  novedades: 'Ver Novedades',
}

const INTERNAL = /^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/

/** Up to three ways to go on from an answer: one per screen, in the order Vito looked. */
export function answerActions(tools: { name: string; ok: boolean; link?: string }[] | null | undefined): { label: string; to: string }[] {
  const out: { label: string; to: string }[] = []
  for (const t of tools ?? []) {
    const label = ACTION[t.name]
    if (!t.ok || !label || !t.link || !INTERNAL.test(t.link)) continue
    if (out.some((a) => a.to === t.link || a.label === label)) continue
    out.push({ label, to: t.link })
  }
  return out.slice(0, 3)
}
