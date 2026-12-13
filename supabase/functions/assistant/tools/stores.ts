import { addDays, id, int, obj, text } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

interface StoreRow {
  id: string
  name: string | null
  address: string
  area: string | null
  customer_number: string | null
  location_status: string
}

/** Stores of the company by name, address, area or customer number (the directory's search). */
export const searchStores: Tool<{ query: string; limit: number }> = {
  label: 'Buscando locales…',
  spec: {
    name: 'buscar_locales',
    description: 'Busca locales de la empresa por nombre, dirección, barrio o número de cliente. Devuelve id, nombre, dirección, zona, número de cliente y si la ubicación está verificada.',
    parameters: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Lo que se busca: "Cabildo 2280", "Kiosco Lili", "9320", "Belgrano".' },
        limite: { type: 'integer', minimum: 1, maximum: 20, description: 'Cuántos como máximo (10 si no se dice).' },
      },
      required: ['texto'],
      additionalProperties: false,
    },
  },
  parse(args) {
    const a = obj(args)
    const query = text(a?.texto, 80, 'qué buscar')
    return query.ok ? { ok: true, value: { query: query.value, limit: int(a?.limite, 1, 20, 10) } } : query
  },
  async run(ctx, { query, limit }) {
    const { data, error } = await ctx.db.rpc('search_stores', { p_company: ctx.company, p_query: query, p_limit: limit })
    if (error) throw new Error(error.message)
    const stores = ((data ?? []) as StoreRow[]).map((s) => ({
      local_id: s.id, nombre: s.name, direccion: s.address, zona: s.area,
      numero_cliente: s.customer_number, ubicacion: s.location_status, enlace: links.store(s.id),
    }))
    return { buscado: query, locales: stores }
  },
}

interface History {
  store: { id: string; name: string | null; address: string; area: string | null; customer_number: string | null } | null
  visits: { date: string; status: string; review: string; consent: string | null; merchandiser: string; displays: string[]; metrics: { name: string; quantity: number }[] }[]
}

/** A store's last visits (up to 30): who, when, how it went, what was set up, and its rapport. */
export const storeHistory: Tool<{ store: string }> = {
  label: 'Mirando el historial del local…',
  spec: {
    name: 'historial_local',
    description: 'El historial de un local: sus últimas visitas (hasta 30) con fecha, activador, estado, respuesta del local, exhibiciones armadas y números de trabajo; y su trato (reputación). Necesita el local_id (sacalo de buscar_locales). Trae el enlace a la ficha del local.',
    parameters: {
      type: 'object',
      properties: { local_id: { type: 'string', description: 'El id del local.' } },
      required: ['local_id'],
      additionalProperties: false,
    },
  },
  parse(args) {
    const store = id(obj(args)?.local_id, 'el local_id')
    return store.ok ? { ok: true, value: { store: store.value } } : store
  },
  async run(ctx, { store }) {
    const [history, reputation] = await Promise.all([
      ctx.db.rpc('client_history', { p_company: ctx.company, p_store: store }),
      ctx.db.rpc('store_reputation', { p_company: ctx.company, p_stores: [store] }),
    ])
    if (history.error) throw new Error(history.error.message)
    const h = history.data as History | null
    if (!h?.store) return { error: 'No encontré ese local, o no lo podés ver.' }
    const rep = ((reputation.data ?? []) as { score: number; rated: number; last_rated: string }[])[0]
    return {
      local: { local_id: h.store.id, nombre: h.store.name, direccion: h.store.address, zona: h.store.area, numero_cliente: h.store.customer_number },
      enlace: links.store(store),
      trato: rep ? { puntaje: rep.score, visitas_calificadas: rep.rated, ultima: rep.last_rated } : null,
      visitas: h.visits.map((v) => ({
        fecha: v.date, activador: v.merchandiser, estado: v.status, revision: v.review, respuesta_local: v.consent,
        exhibiciones: v.displays, numeros: v.metrics.map((m) => `${m.name}: ${m.quantity}`),
      })),
    }
  },
}

interface MapRow {
  id: string
  name: string | null
  address: string
  area: string | null
  customer_number: string | null
  last_visit_date: string | null
  last_merchandiser: string | null
  visits_90d: number
}

/** Stores without a visit for a while (or never), the longest first. */
export const unvisited: Tool<{ days: number; area: string | null; limit: number }> = {
  label: 'Buscando locales sin visitar…',
  spec: {
    name: 'locales_sin_visitar',
    description: 'Locales que no se visitan hace al menos N días (o nunca), los de hace más tiempo primero, con su última visita y quién la hizo. Se puede filtrar por zona.',
    parameters: {
      type: 'object',
      properties: {
        dias: { type: 'integer', minimum: 1, maximum: 365, description: 'Hace cuántos días como mínimo (30 si no se dice).' },
        zona: { type: 'string', description: 'Solo de esta zona o barrio (opcional).' },
        limite: { type: 'integer', minimum: 1, maximum: 50, description: 'Cuántos como máximo (20).' },
      },
      additionalProperties: false,
    },
  },
  parse(args) {
    const a = obj(args)
    const area = typeof a?.zona === 'string' && a.zona.trim() ? a.zona.trim().slice(0, 60) : null
    return { ok: true, value: { days: int(a?.dias, 1, 365, 30), area, limit: int(a?.limite, 1, 50, 20) } }
  },
  async run(ctx, { days, area, limit }) {
    const { data, error } = await ctx.db.rpc('store_map', { p_company: ctx.company })
    if (error) throw new Error(error.message)
    const since = addDays(ctx.today, -days)
    const fold = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    const rows = ((data ?? []) as MapRow[])
      .filter((s) => !s.last_visit_date || s.last_visit_date <= since)
      .filter((s) => !area || fold(s.area ?? '').includes(fold(area)))
      .sort((x, y) => (x.last_visit_date ?? '').localeCompare(y.last_visit_date ?? ''))
    return {
      sin_visita_desde: since,
      enlace: links.assign(),
      total: rows.length,
      locales: rows.slice(0, limit).map((s) => ({
        local_id: s.id, nombre: s.name, direccion: s.address, zona: s.area, numero_cliente: s.customer_number,
        ultima_visita: s.last_visit_date, ultimo_activador: s.last_merchandiser, visitas_90_dias: s.visits_90d, enlace: links.store(s.id),
      })),
    }
  },
}
