import { int, obj, text } from './args.ts'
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
      numero_cliente: s.customer_number, ubicacion: s.location_status,
    }))
    return { buscado: query, locales: stores }
  },
}
