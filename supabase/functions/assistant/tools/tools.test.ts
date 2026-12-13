import { describe, expect, it } from 'vitest'
import { fakeDb } from '../testing/fake-db.ts'
import { TOOLS } from './index.ts'
import { issues } from './issues.ts'
import { memberDay, people, toReview } from './people.ts'
import { requests, sellers } from './sellers.ts'
import { searchStores, storeHistory, unvisited } from './stores.ts'
import { teamDay } from './team.ts'
import { results } from './results.ts'
import { directory } from './directory.ts'

const P = '01a12c4b-1169-7e4b-85ba-aedf5c6d965b'
const { ctx } = fakeDb({})

describe('tools: the model’s arguments are checked, and they run as the person', () => {
  it('every tool has a unique name, a label and only read-only names', () => {
    const names = TOOLS.map((t) => t.spec.name)
    expect(new Set(names).size).toBe(names.length)
    expect(names).toHaveLength(12)
    for (const t of TOOLS) expect(t.label).toMatch(/…$/)
  })

  it('the team on a day: today by default; a wrong date is refused; each one links to their day', async () => {
    expect(teamDay.parse({}, ctx)).toEqual({ ok: true, value: { date: null } })
    expect(teamDay.parse({ fecha: '11/12/2026' }, ctx).ok).toBe(false)
    const f = fakeDb({ team_day: [{ person_id: P, first_name: 'Diego', last_name: 'C', total: 7, visited: 2, in_progress: 1, refused: 0, closed: 0, to_review: 2, needs_fix: 0, approved: 0 }] })
    const out = await teamDay.run(f.ctx, { date: null }) as { activadores: { sin_visitar: number; enlace: string }[] }
    expect(f.calls[0]).toMatchObject({ name: 'team_day', args: { p_company: 'c1', p_date: '2026-12-11' } })
    expect(out.activadores[0]).toMatchObject({ sin_visitar: 5, enlace: `/s/today/${P}?date=2026-12-11` })
  })

  it('searching stores: a text is needed; the limit stays within 1–20', () => {
    expect(searchStores.parse({}, ctx).ok).toBe(false)
    expect(searchStores.parse({ texto: ' Cabildo ', limite: 500 }, ctx)).toEqual({ ok: true, value: { query: 'Cabildo', limit: 20 } })
  })

  it('people: who is who, with roles in Spanish and no phone', async () => {
    const f = fakeDb({ company_people: [{ person_id: P, first_name: 'Diego', last_name: 'C', roles: ['merchandiser'], status: 'active', last_activity_at: null, phone_last4: '1234' }] })
    const out = await people.run(f.ctx, {})
    expect(out).toEqual({ personas: [{ persona_id: P, nombre: 'Diego C', roles: ['activador'], activa: true, ultima_actividad: null }] })
  })

  it('a day needs a real id (never a name); it reads that person’s stops in order', async () => {
    expect(memberDay.parse({ persona_id: 'Diego' }, ctx).ok).toBe(false)
    expect(memberDay.parse({ persona_id: P.toUpperCase(), fecha: '2026-12-10' }, ctx)).toEqual({ ok: true, value: { person: P, date: '2026-12-10' } })
    const f = fakeDb({ visit: [{ id: 'v1', work_status: 'done', review_status: 'unreviewed', arrived_at: null, finished_at: null, consent: 'accepted', task: null, store: { id: 's1', name: 'Kiosco', address: 'Cabildo 1', area: 'Belgrano', customer_number: '9' } }] })
    const out = await memberDay.run(f.ctx, { person: P, date: null }) as { enlace: string; locales: { local: string; estado: string }[] }
    expect(f.calls[0]?.steps).toContainEqual(['eq', 'merchandiser_id', P])
    expect(f.calls[0]?.steps).toContainEqual(['eq', 'company_id', 'c1'])
    expect(f.calls[0]?.steps).toContainEqual(['is', 'deleted_at', null])
    expect(out.enlace).toBe(`/s/today/${P}?date=2026-12-11`)
    expect(out.locales[0]).toMatchObject({ local: 'Kiosco', estado: 'done' })
  })

  it('to review: finished and unreviewed by default, or sent back; each links to its review', async () => {
    expect(toReview.parse({ tipo: 'cualquiera' }, ctx)).toEqual({ ok: true, value: { kind: 'por_revisar' } })
    const f = fakeDb({ visit: [{ id: 'v9', work_status: 'done', review_status: 'unreviewed', store: null, merchandiser: { first_name: 'Ana', last_name: 'P' }, work_date: '2026-12-10' }] })
    const out = await toReview.run(f.ctx, { kind: 'por_revisar' }) as { visitas: { enlace: string; activador: string }[] }
    expect(f.calls[0]?.steps).toContainEqual(['in', 'work_status', ['done', 'refused', 'closed']])
    expect(out.visitas[0]).toMatchObject({ enlace: '/review/v9', activador: 'Ana P' })
  })

  it('a store’s history needs its id; it brings visits, rapport and the link, without photos', async () => {
    expect(storeHistory.parse({ local_id: 'Kiosco Pepe' }, ctx).ok).toBe(false)
    const f = fakeDb({
      client_history: { store: { id: 's1', name: 'Kiosco', address: 'Cabildo 1', area: null, customer_number: null }, visits: [{ date: '2026-12-01', status: 'done', review: 'approved', consent: 'accepted', merchandiser: 'Ana', displays: ['Punta'], metrics: [{ name: 'Frentes', quantity: 4 }], photos: ['x.jpg'] }] },
      store_reputation: [{ score: 4.5, rated: 3, last_rated: '2026-12-01' }],
    })
    const out = await storeHistory.run(f.ctx, { store: 's1' }) as Record<string, unknown>
    expect(out).toMatchObject({ enlace: '/stores/s1', trato: { puntaje: 4.5 }, visitas: [{ numeros: ['Frentes: 4'], exhibiciones: ['Punta'] }] })
    expect(JSON.stringify(out)).not.toContain('x.jpg')
    expect(await storeHistory.run(fakeDb({}).ctx, { store: 's1' })).toHaveProperty('error')
  })

  it('stores not visited: never or before the cutoff, the oldest first, by area without accents', async () => {
    expect(unvisited.parse({ dias: 9000, limite: 0 }, ctx)).toEqual({ ok: true, value: { days: 365, area: null, limit: 1 } })
    const row = (id: string, area: string, last: string | null) => ({ id, name: id, address: 'x', area, customer_number: null, last_visit_date: last, last_merchandiser: null, visits_90d: 0 })
    const f = fakeDb({ store_map: [row('a', 'Núñez', '2026-12-10'), row('b', 'Nuñez', '2026-10-01'), row('c', 'Nunez', null), row('d', 'Belgrano', null)] })
    const out = await unvisited.run(f.ctx, { days: 30, area: 'nunez', limit: 20 }) as { sin_visita_desde: string; locales: { local_id: string }[] }
    expect(out.sin_visita_desde).toBe('2026-11-11')
    expect(out.locales.map((l) => l.local_id)).toEqual(['c', 'b'])
  })

  it('periods: the last 30 days by default; reversed or longer than a year is refused', () => {
    expect(sellers.parse({}, ctx)).toEqual({ ok: true, value: { from: '2026-11-12', to: '2026-12-11' } })
    expect(sellers.parse({ desde: '2026-12-10', hasta: '2026-12-01' }, ctx).ok).toBe(false)
    expect(issues.parse({ desde: '2024-01-01', hasta: '2026-01-01' }, ctx).ok).toBe(false)
    expect(issues.parse({ estado: 'resueltas' }, ctx)).toMatchObject({ ok: true, value: { status: 'resueltas' } })
  })

  it('requests and issues read their tables for the company, without deleted rows', async () => {
    const f = fakeDb({ activation_request: [{ status: 'open', note: 'Quiere heladera', created_at: '2026-12-09T10:00:00Z', scheduled_for: null, answer: null, asker: { first_name: 'Juan', last_name: 'V' }, assignee: null, store: null }] })
    const out = await requests.run(f.ctx, { which: 'abiertos' }) as { pedidos: { vendedor: string }[] }
    expect(f.calls[0]?.steps).toContainEqual(['in', 'status', ['open']])
    expect(out.pedidos[0]?.vendedor).toBe('Juan V')
    const g = fakeDb({ issue_type: [{ id: 1, name: 'Falta de stock' }], store_issue: [{ type_id: 1, note: null, status: 'open', created_at: '2026-12-10T12:00:00Z', resolution: null, creator: null, store: null }] })
    const list = await issues.run(g.ctx, { status: 'abiertas', from: '2026-12-01', to: '2026-12-11' }) as { novedades: { tipo: string }[] }
    expect(g.calls[1]?.steps).toContainEqual(['eq', 'status', 'open'])
    expect(g.calls[1]?.steps).toContainEqual(['is', 'deleted_at', null])
    expect(list.novedades[0]?.tipo).toBe('Falta de stock')
  })

  it('results by activador: this month by default; ranked by activations, with the team’s totals', async () => {
    expect(results.parse({}, ctx)).toEqual({ ok: true, value: { from: '2026-12-01', to: '2026-12-11' } })
    expect(results.parse({ desde: '2026-12-10', hasta: '2026-12-01' }, ctx).ok).toBe(false)
    const v = (m: string, d: string, ws: string, rs = 'unreviewed') => ({ m, d, ws, rs, da: ws === 'done' ? 2 : 0, ph: 3 })
    const f = fakeDb({ report_facts: {
      people: [{ id: 'a', first: 'Ana', last: 'P' }, { id: 'b', first: 'Beto', last: null }],
      visits: [v('a', '2026-12-02', 'done', 'approved'), v('b', '2026-12-02', 'done'), v('b', '2026-12-03', 'done'), v('b', '2026-12-03', 'refused'), v('a', '2026-12-04', 'pending')],
    } })
    const out = await results.run(f.ctx, { from: '2026-12-01', to: '2026-12-11' }) as { activadores: Record<string, unknown>[]; totales: Record<string, number> }
    expect(f.calls[0]).toMatchObject({ name: 'report_facts', args: { p_company: 'c1', p_from: '2026-12-01', p_to: '2026-12-11' } })
    expect(out.activadores.map((r) => r.activador)).toEqual(['Beto', 'Ana P'])
    expect(out.activadores[0]).toMatchObject({ activaciones: 2, rechazos: 1, dias_trabajados: 2, exhibiciones_con_foto: 4 })
    expect(out.activadores[1]).toMatchObject({ activaciones: 1, pendientes: 1, aprobadas: 1, dias_trabajados: 1 })
    expect(out.totales).toMatchObject({ activaciones: 3, visitas: 5 })
    expect((out as unknown as { por_dia: unknown }).por_dia).toEqual([{ fecha: '2026-12-02', activaciones: 2 }, { fecha: '2026-12-03', activaciones: 1 }])
  })

  it('the directory in numbers: active stores by channel (chains), with shares, archived apart', async () => {
    const r = (channel: string | null, area = 'Belgrano', removed: string | null = null) => ({ area, location_status: 'verified', removed_at: removed, channel: channel ? { name: channel } : null, seller: null })
    const f = fakeDb({ store: [r('The Best'), r('The Best'), r('Zeus Drugstores'), r(null), r('The Best', 'Núñez', '2026-12-01')] })
    const out = await directory.run(f.ctx, { by: 'canal' }) as { locales_activos: number; archivados: number; por_canal: unknown[]; por_zona?: unknown }
    expect(f.calls[0]?.steps).toContainEqual(['eq', 'company_id', 'c1'])
    expect(f.calls[0]?.steps).toContainEqual(['range', 0, 999])
    expect(out).toMatchObject({ locales_activos: 4, archivados: 1 })
    expect(out.por_canal).toEqual([
      { nombre: 'The Best', locales: 2, porcentaje: 50 },
      { nombre: 'Zeus Drugstores', locales: 1, porcentaje: 25 },
      { nombre: 'Sin dato', locales: 1, porcentaje: 25 },
    ])
    expect(out.por_zona).toBeUndefined()
  })
})
