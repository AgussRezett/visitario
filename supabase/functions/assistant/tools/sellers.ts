import { obj, oneOf, period } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

interface CoverageRow {
  name: string
  clients: number
  visited_clients: number
  activated_clients: number
  visits: number
  orders: number
  no_orders: number
  closed: number
  monthly_target: number | null
}

/** Each seller's coverage in a period: their clients, how many were visited and activated. */
export const sellers: Tool<{ from: string; to: string }> = {
  label: 'Mirando a los vendedores…',
  spec: {
    name: 'vendedores',
    description: 'Cada vendedor en un período: cuántos clientes tiene, cuántos se visitaron y se activaron, sus visitas, pedidos, sin pedido, cerrados y su objetivo mensual. Sin fechas: los últimos 30 días.',
    parameters: {
      type: 'object',
      properties: { desde: { type: 'string', description: 'AAAA-MM-DD' }, hasta: { type: 'string', description: 'AAAA-MM-DD' } },
      additionalProperties: false,
    },
  },
  parse: (args, ctx) => {
    const p = period(obj(args), ctx.today)
    return p.ok ? { ok: true, value: p.value } : p
  },
  async run(ctx, { from, to }) {
    const { data, error } = await ctx.db.rpc('seller_coverage', { p_company: ctx.company, p_from: from, p_to: to })
    if (error) throw new Error(error.message)
    return {
      desde: from, hasta: to,
      vendedores: ((data ?? []) as CoverageRow[]).map((s) => ({
        vendedor: s.name, clientes: s.clients, visitados: s.visited_clients, activados: s.activated_clients,
        visitas: s.visits, pedidos: s.orders, sin_pedido: s.no_orders, cerrados: s.closed, objetivo_mensual: s.monthly_target,
      })),
    }
  },
}

interface RequestRow {
  status: string
  note: string | null
  created_at: string
  scheduled_for: string | null
  answer: string | null
  asker: { first_name: string | null; last_name: string | null } | null
  assignee: { first_name: string | null } | null
  store: { name: string | null; address: string; area: string | null; customer_number: string | null } | null
}

const STATUS = { abiertos: ['open'], agendados: ['scheduled'], todos: ['open', 'scheduled', 'dismissed'] } as const

/** Sellers' requests to activate a client: open, scheduled, or all. */
export const requests: Tool<{ which: keyof typeof STATUS }> = {
  label: 'Mirando los pedidos de activación…',
  spec: {
    name: 'pedidos_de_activacion',
    description: 'Los pedidos de los vendedores para activar un cliente: abiertos (sin agendar), agendados (con día y activador) o todos. Con el vendedor que lo pidió, su nota y el local. Se agendan en Asignar.',
    parameters: {
      type: 'object',
      properties: { estado: { type: 'string', enum: ['abiertos', 'agendados', 'todos'], description: 'Por defecto, abiertos.' } },
      additionalProperties: false,
    },
  },
  parse: (args) => ({ ok: true, value: { which: oneOf(obj(args)?.estado, ['abiertos', 'agendados', 'todos'] as const, 'abiertos') } }),
  async run(ctx, { which }) {
    const { data, error } = await ctx.db.from('activation_request').select(`status, note, created_at, scheduled_for, answer,
      asker:person!activation_request_requested_by_fkey (first_name, last_name),
      assignee:person!activation_request_scheduled_merchandiser_fkey (first_name),
      store:store!activation_request_company_id_store_id_fkey (name, address, area, customer_number)`)
      .eq('company_id', ctx.company).in('status', [...STATUS[which]]).is('deleted_at', null).order('created_at').limit(50)
    if (error) throw new Error(error.message)
    return {
      enlace: links.assign(),
      pedidos: ((data ?? []) as RequestRow[]).map((r) => ({
        estado: r.status, pedido_el: r.created_at.slice(0, 10), vendedor: [r.asker?.first_name, r.asker?.last_name].filter(Boolean).join(' '),
        nota: r.note, local: r.store?.name ?? null, direccion: r.store?.address, zona: r.store?.area, numero_cliente: r.store?.customer_number,
        agendado_para: r.scheduled_for, con: r.assignee?.first_name ?? null, respuesta: r.answer,
      })),
    }
  },
}
