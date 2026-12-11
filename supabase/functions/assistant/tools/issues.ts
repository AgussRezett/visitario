import { obj, oneOf, period } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

interface IssueRow {
  type_id: number
  note: string | null
  status: string
  created_at: string
  resolution: string | null
  creator: { first_name: string | null; last_name: string | null } | null
  store: { id: string; name: string | null; address: string; area: string | null } | null
}

/** What activadores reported in stores (no stock, prices, an order…), open or resolved. */
export const issues: Tool<{ status: 'abiertas' | 'resueltas' | 'todas'; from: string; to: string }> = {
  label: 'Mirando las novedades…',
  spec: {
    name: 'novedades',
    description: 'Las novedades que los activadores reportaron en los locales (falta de stock, precios, pedidos, etc.): tipo, nota, local, quién la cargó y si está abierta o resuelta. Sin fechas: los últimos 30 días.',
    parameters: {
      type: 'object',
      properties: {
        estado: { type: 'string', enum: ['abiertas', 'resueltas', 'todas'], description: 'Por defecto, abiertas.' },
        desde: { type: 'string', description: 'AAAA-MM-DD' },
        hasta: { type: 'string', description: 'AAAA-MM-DD' },
      },
      additionalProperties: false,
    },
  },
  parse(args, ctx) {
    const a = obj(args)
    const p = period(a, ctx.today)
    if (!p.ok) return p
    return { ok: true, value: { status: oneOf(a?.estado, ['abiertas', 'resueltas', 'todas'] as const, 'abiertas'), ...p.value } }
  },
  async run(ctx, { status, from, to }) {
    const [types, list] = await Promise.all([
      ctx.db.from('issue_type').select('id, name').eq('company_id', ctx.company),
      (() => {
        let q = ctx.db.from('store_issue').select(`type_id, note, status, created_at, resolution,
          creator:person!store_issue_created_by_fkey (first_name, last_name),
          store:store!store_issue_company_id_store_id_fkey (id, name, address, area)`)
          .eq('company_id', ctx.company).is('deleted_at', null).gte('created_at', `${from}T00:00:00-03:00`).lte('created_at', `${to}T23:59:59-03:00`)
        if (status !== 'todas') q = q.eq('status', status === 'abiertas' ? 'open' : 'resolved')
        return q.order('created_at', { ascending: false }).limit(60)
      })(),
    ])
    if (list.error) throw new Error(list.error.message)
    const names = new Map(((types.data ?? []) as { id: number; name: string }[]).map((t) => [t.id, t.name]))
    return {
      desde: from, hasta: to, enlace: links.issues(),
      novedades: ((list.data ?? []) as IssueRow[]).map((i) => ({
        tipo: names.get(i.type_id) ?? null, nota: i.note, estado: i.status, fecha: i.created_at.slice(0, 10),
        cargo: [i.creator?.first_name, i.creator?.last_name].filter(Boolean).join(' '),
        local: i.store?.name ?? null, direccion: i.store?.address, zona: i.store?.area, resolucion: i.resolution,
      })),
    }
  },
}
