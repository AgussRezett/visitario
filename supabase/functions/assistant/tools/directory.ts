import { obj, oneOf } from './args.ts'
import { links } from './links.ts'
import type { Tool } from './types.ts'

interface StoreRow {
  area: string | null
  location_status: string
  removed_at: string | null
  channel: { name: string } | null
  seller: { name: string } | null
}

const PAGE = 1000
const MAX_PAGES = 30

/** Counts with their share, biggest first; the long tail folded into "Otros". */
function breakdown(values: (string | null)[], top = 15) {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v ?? 'Sin dato', (counts.get(v ?? 'Sin dato') ?? 0) + 1)
  const total = values.length || 1
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const head = sorted.slice(0, top)
  const rest = sorted.slice(top).reduce((n, [, c]) => n + c, 0)
  if (rest) head.push([`Otros (${sorted.length - top})`, rest])
  return head.map(([nombre, locales]) => ({ nombre, locales, porcentaje: Math.round((locales / total) * 1000) / 10 }))
}

const BY = ['canal', 'zona', 'vendedor', 'ubicacion', 'todo'] as const
const LOCATION: Record<string, string> = { verified: 'Verificada', approximate: 'Aproximada', unverified: 'Sin verificar' }

/** The whole directory in numbers: how the stores split by channel or chain, area, seller, location. */
export const directory: Tool<{ by: (typeof BY)[number] }> = {
  label: 'Mirando el directorio completo…',
  spec: {
    name: 'resumen_directorio',
    description: 'El directorio completo de locales en números: cuántos hay y cómo se reparten, con cantidad y porcentaje, por canal (el canal incluye las cadenas: The Best, Zeus, kioscos, autoservicios…), por zona o barrio, por vendedor y por estado de la ubicación. Usala para repartos, porcentajes y "cuántos locales hay de…".',
    parameters: {
      type: 'object',
      properties: {
        por: { type: 'string', enum: [...BY], description: 'Qué reparto traer. Por defecto, todo.' },
      },
      additionalProperties: false,
    },
  },
  parse: (args) => ({ ok: true, value: { by: oneOf(obj(args)?.por, BY, 'todo') } }),
  async run(ctx, { by }) {
    const rows: StoreRow[] = []
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await ctx.db.from('store')
        .select('area, location_status, removed_at, channel:channel!store_company_id_channel_id_fkey (name), seller:seller!store_company_id_seller_id_fkey (name)')
        .eq('company_id', ctx.company).is('deleted_at', null).order('id').range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw new Error(error.message)
      const got = (data ?? []) as StoreRow[]
      rows.push(...got)
      if (got.length < PAGE) break
    }
    const active = rows.filter((r) => !r.removed_at)
    const out: Record<string, unknown> = {
      locales_activos: active.length,
      archivados: rows.length - active.length,
      nota: 'porcentaje sobre los locales activos del directorio. "Sin dato": el local no tiene ese campo cargado.',
      enlace: links.directory(),
    }
    if (by === 'todo' || by === 'canal') out.por_canal = breakdown(active.map((r) => r.channel?.name ?? null))
    if (by === 'todo' || by === 'zona') out.por_zona = breakdown(active.map((r) => r.area))
    if (by === 'todo' || by === 'vendedor') out.por_vendedor = breakdown(active.map((r) => r.seller?.name ?? null))
    if (by === 'todo' || by === 'ubicacion') out.por_ubicacion = breakdown(active.map((r) => LOCATION[r.location_status] ?? r.location_status))
    return out
  },
}
