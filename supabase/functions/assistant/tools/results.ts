import { obj, optionalDate } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

interface FactVisit {
  d: string
  m: string
  ws: string
  rs: string
  da: number
  ph: number
}

interface Facts {
  visits: FactVisit[]
  people: { id: string; first: string | null; last: string | null }[]
}

interface Row {
  activador: string
  activaciones: number
  rechazos: number
  cerrados: number
  pendientes: number
  visitas: number
  exhibiciones_con_foto: number
  fotos: number
  dias_trabajados: number
  aprobadas: number
  para_corregir: number
}

const monthStart = (today: string) => `${today.slice(0, 8)}01`

/**
 * Results by activador in a period: activations (finished visits), refusals, displays set up,
 * photos, days worked, reviews. Ranked, with the team's totals. The same facts as Reportes.
 */
export const results: Tool<{ from: string; to: string }> = {
  label: 'Sumando los resultados del equipo…',
  spec: {
    name: 'resultados_por_activador',
    description: 'Resultados de cada activador en un período, ordenados de más a menos activaciones: activaciones (visitas terminadas), rechazos, cerrados, pendientes, exhibiciones con foto, fotos, días trabajados, aprobadas y para corregir; más los totales del equipo y las activaciones del equipo día por día. Usala para rankings ("quién activó más este mes"), comparar activadores o resumir un período. Sin fechas: desde el 1 del mes hasta hoy.',
    parameters: {
      type: 'object',
      properties: {
        desde: { type: 'string', description: 'AAAA-MM-DD. Sin fecha: el 1 del mes actual.' },
        hasta: { type: 'string', description: 'AAAA-MM-DD. Sin fecha: hoy.' },
      },
      additionalProperties: false,
    },
  },
  parse(args, ctx) {
    const a = obj(args)
    const from = optionalDate(a?.desde)
    const to = optionalDate(a?.hasta)
    if (!from.ok) return from
    if (!to.ok) return to
    const end = to.value ?? ctx.today
    const start = from.value ?? monthStart(end)
    if (start > end) return { ok: false, error: '"desde" va antes que "hasta".' }
    if (Date.parse(end) - Date.parse(start) > 366 * 86_400_000) return { ok: false, error: 'Como mucho un año por consulta.' }
    return { ok: true, value: { from: start, to: end } }
  },
  async run(ctx, { from, to }) {
    const { data, error } = await ctx.db.rpc('report_facts', { p_company: ctx.company, p_from: from, p_to: to })
    if (error) throw new Error(error.message)
    const facts = (data ?? { visits: [], people: [] }) as Facts
    const names = new Map(facts.people.map((p) => [p.id, [p.first, p.last].filter(Boolean).join(' ') || 'Sin nombre']))
    const rows = new Map<string, Row & { days: Set<string> }>()
    const byDay = new Map<string, number>()
    for (const v of facts.visits) {
      if (v.ws === 'done') byDay.set(v.d, (byDay.get(v.d) ?? 0) + 1)
      let r = rows.get(v.m)
      if (!r) {
        r = { activador: names.get(v.m) ?? 'Sin nombre', activaciones: 0, rechazos: 0, cerrados: 0, pendientes: 0, visitas: 0, exhibiciones_con_foto: 0, fotos: 0, dias_trabajados: 0, aprobadas: 0, para_corregir: 0, days: new Set() }
        rows.set(v.m, r)
      }
      r.visitas++
      if (v.ws === 'done') r.activaciones++
      else if (v.ws === 'refused') r.rechazos++
      else if (v.ws === 'closed') r.cerrados++
      else r.pendientes++
      if (v.ws !== 'pending') r.days.add(v.d)
      r.exhibiciones_con_foto += v.da
      r.fotos += v.ph
      if (v.rs === 'approved') r.aprobadas++
      if (v.rs === 'needs_fix') r.para_corregir++
    }
    const ranking = [...rows.values()]
      .map(({ days, ...r }) => ({ ...r, dias_trabajados: days.size }))
      .sort((a, b) => b.activaciones - a.activaciones || b.exhibiciones_con_foto - a.exhibiciones_con_foto || a.activador.localeCompare(b.activador))
    const sum = (k: keyof Row) => ranking.reduce((n, r) => n + (r[k] as number), 0)
    return {
      desde: from, hasta: to,
      nota: 'activaciones = visitas terminadas en el local; rechazos = el local no aceptó; cerrados = el local estaba cerrado.',
      activadores: ranking,
      totales: { activaciones: sum('activaciones'), rechazos: sum('rechazos'), cerrados: sum('cerrados'), pendientes: sum('pendientes'), visitas: sum('visitas'), exhibiciones_con_foto: sum('exhibiciones_con_foto'), fotos: sum('fotos') },
      // The team's activations day by day (days with any), for the evolution in the period.
      por_dia: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, activaciones]) => ({ fecha, activaciones })),
      enlace: links.reports(),
    }
  },
}
