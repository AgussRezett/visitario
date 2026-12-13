import { id, obj, oneOf, optionalDate } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

const name = (p: { first_name?: string | null; last_name?: string | null } | null | undefined) =>
  [p?.first_name, p?.last_name].filter(Boolean).join(' ')

interface PersonRow {
  person_id: string
  first_name: string
  last_name: string
  roles: string[]
  status: string
  last_activity_at: string | null
}

const ROLE: Record<string, string> = { merchandiser: 'activador', supervisor: 'supervisor', admin: 'administrador', seller: 'vendedor' }

/** The people of the company the person can see, to know who is who (and their ids). */
export const people: Tool<Record<string, never>> = {
  label: 'Mirando quién es quién…',
  spec: {
    name: 'personas',
    description: 'Las personas de la empresa que podés ver: nombre, id, roles (activador, supervisor, administrador, vendedor), si están activas y su última actividad. Usala para encontrar el id de un activador por su nombre.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  parse: () => ({ ok: true, value: {} }),
  async run(ctx) {
    const { data, error } = await ctx.db.rpc('company_people', { p_company: ctx.company })
    if (error) throw new Error(error.message)
    return {
      personas: ((data ?? []) as PersonRow[]).map((p) => ({
        persona_id: p.person_id, nombre: name(p), roles: (p.roles ?? []).map((r) => ROLE[r] ?? r),
        activa: p.status === 'active', ultima_actividad: p.last_activity_at,
      })),
    }
  },
}

const VISIT = `id, sort_order, work_status, review_status, arrived_at, finished_at, consent, task,
  store:store!visit_company_id_store_id_fkey (id, name, address, area, customer_number)`

interface VisitRow {
  id: string
  work_status: string
  review_status: string
  arrived_at: string | null
  finished_at: string | null
  consent: string | null
  task: string | null
  work_date?: string
  store: { id: string; name: string | null; address: string; area: string | null; customer_number: string | null } | null
  merchandiser?: { first_name: string | null; last_name: string | null } | null
}

const visitOut = (v: VisitRow) => ({
  visita_id: v.id, local: v.store?.name ?? null, direccion: v.store?.address, zona: v.store?.area, numero_cliente: v.store?.customer_number,
  local_id: v.store?.id, estado: v.work_status, revision: v.review_status, llego: v.arrived_at, termino: v.finished_at,
  respuesta_local: v.consent, tarea: v.task,
})

/** One activador's day: their stops in order, with how each one went. */
export const memberDay: Tool<{ person: string; date: string | null }> = {
  label: 'Mirando la jornada…',
  spec: {
    name: 'jornada_de_activador',
    description: 'La jornada de un activador en un día: sus locales en orden, con estado (pending, in_progress, done, refused, closed), revisión, hora de llegada y de fin, y la respuesta del local. Necesita el persona_id (sacalo de personas o equipo_del_dia). Trae el enlace a la jornada.',
    parameters: {
      type: 'object',
      properties: {
        persona_id: { type: 'string', description: 'El id del activador.' },
        fecha: { type: 'string', description: 'AAAA-MM-DD. Sin fecha: hoy.' },
      },
      required: ['persona_id'],
      additionalProperties: false,
    },
  },
  parse(args) {
    const a = obj(args)
    const person = id(a?.persona_id, 'el persona_id')
    if (!person.ok) return person
    const date = optionalDate(a?.fecha)
    return date.ok ? { ok: true, value: { person: person.value, date: date.value } } : date
  },
  async run(ctx, { person, date }) {
    const day = date ?? ctx.today
    const { data, error } = await ctx.db.from('visit').select(VISIT).eq('company_id', ctx.company).eq('merchandiser_id', person)
      .eq('work_date', day).is('deleted_at', null).order('sort_order').limit(150)
    if (error) throw new Error(error.message)
    const visits = (data ?? []) as VisitRow[]
    return { fecha: day, enlace: links.memberDay(person, day), locales: visits.map(visitOut), sin_jornada: visits.length === 0 }
  },
}

const FINISHED = ['done', 'refused', 'closed']

/** What is waiting for the supervisor: visits to review, or sent back to be fixed. */
export const toReview: Tool<{ kind: 'por_revisar' | 'para_corregir' }> = {
  label: 'Mirando lo que falta revisar…',
  spec: {
    name: 'visitas_para_revisar',
    description: 'Visitas terminadas que esperan revisión (por_revisar) o que se mandaron a corregir y siguen así (para_corregir), las más viejas primero, con activador, local, fecha y el enlace para revisarla.',
    parameters: {
      type: 'object',
      properties: { tipo: { type: 'string', enum: ['por_revisar', 'para_corregir'], description: 'Por defecto, por_revisar.' } },
      additionalProperties: false,
    },
  },
  parse: (args) => ({ ok: true, value: { kind: oneOf(obj(args)?.tipo, ['por_revisar', 'para_corregir'] as const, 'por_revisar') } }),
  async run(ctx, { kind }) {
    let q = ctx.db.from('visit').select(`${VISIT}, work_date, merchandiser:person!visit_merchandiser_id_fkey (first_name, last_name)`)
      .eq('company_id', ctx.company).is('deleted_at', null)
    q = kind === 'por_revisar' ? q.eq('review_status', 'unreviewed').in('work_status', FINISHED).order('finished_at') : q.eq('review_status', 'needs_fix').order('work_date')
    const { data, error } = await q.limit(40)
    if (error) throw new Error(error.message)
    const visits = (data ?? []) as VisitRow[]
    return {
      tipo: kind,
      enlace: links.reviewList(),
      cantidad_mostrada: visits.length,
      visitas: visits.map((v) => ({ ...visitOut(v), fecha: v.work_date, activador: name(v.merchandiser), enlace: links.review(v.id) })),
    }
  },
}
