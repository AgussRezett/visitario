import { obj, optionalDate } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

interface TeamRow {
  person_id: string
  first_name: string
  last_name: string
  total: number
  visited: number
  in_progress: number
  refused: number
  closed: number
  to_review: number
  needs_fix: number
  approved: number
  last_place: string | null
  last_activity_at: string | null
}

/** How each activador of the person's team is doing on a day (the "Hoy" screen). */
export const teamDay: Tool<{ date: string | null }> = {
  label: 'Mirando cómo viene el equipo…',
  spec: {
    name: 'equipo_del_dia',
    description: 'Cómo viene cada activador del equipo en un día: locales, visitados, en curso, sin visitar, rechazados, cerrados, por revisar, para corregir y aprobados, dónde estuvo por última vez y a qué hora. Sin fecha, hoy.',
    parameters: {
      type: 'object',
      properties: { fecha: { type: 'string', description: 'AAAA-MM-DD. Sin fecha: hoy.' } },
      additionalProperties: false,
    },
  },
  parse(args) {
    const date = optionalDate(obj(args)?.fecha)
    return date.ok ? { ok: true, value: { date: date.value } } : date
  },
  async run(ctx, { date }) {
    const day = date ?? ctx.today
    const { data, error } = await ctx.db.rpc('team_day', { p_company: ctx.company, p_date: day })
    if (error) throw new Error(error.message)
    const people = ((data ?? []) as TeamRow[]).map((r) => ({
      activador: `${r.first_name} ${r.last_name}`.trim(),
      persona_id: r.person_id,
      locales: r.total, visitados: r.visited, en_curso: r.in_progress, sin_visitar: Math.max(0, r.total - r.visited),
      rechazados: r.refused, cerrados: r.closed, por_revisar: r.to_review, para_corregir: r.needs_fix, aprobados: r.approved,
      ultimo_lugar: r.last_place, ultima_actividad: r.last_activity_at, enlace: links.memberDay(r.person_id, day),
    }))
    return { fecha: day, enlace: links.team(day), activadores: people }
  },
}
