import { describe, expect, it } from 'vitest'
import { answerActions, greeting, groupByWhen, lookedAt } from './vito-ui'

describe('vito ui', () => {
  it('greets by the hour', () => {
    expect([4, 5, 12, 13, 19, 20, 23].map(greeting)).toEqual(['Buenas noches', 'Buen día', 'Buen día', 'Buenas tardes', 'Buenas tardes', 'Buenas noches', 'Buenas noches'])
  })
  it('says what it looked at in plain words, never a tool’s name', () => {
    expect(lookedAt([{ name: 'resumen_directorio', ok: true }])).toBe('Revisó el directorio completo')
    expect(lookedAt([{ name: 'personas', ok: true }, { name: 'jornada_de_activador', ok: true }, { name: 'personas', ok: true }, { name: 'novedades', ok: false }]))
      .toBe('Revisó el equipo y una jornada')
    expect(lookedAt([{ name: 'equipo_del_dia', ok: true }, { name: 'vendedores', ok: true }, { name: 'novedades', ok: true }]))
      .toBe('Revisó el día del equipo, los vendedores y las novedades')
    expect(lookedAt([{ name: 'algo_nuevo', ok: true }])).toBeNull()
    expect(lookedAt(null)).toBeNull()
  })
  it('groups conversations by when', () => {
    const c = (day: string) => ({ day })
    expect(groupByWhen([c('2026-12-13'), c('2026-12-12'), c('2026-12-09'), c('2026-11-30')], '2026-12-13').map((g) => [g.when, g.items.length]))
      .toEqual([['Hoy', 1], ['Ayer', 1], ['Esta semana', 1], ['Antes', 1]])
  })
  it('offers to go on to the screens it looked at: once each, at most three, only inside Visitario', () => {
    expect(answerActions([
      { name: 'visitas_para_revisar', ok: true, link: '/s/review' },
      { name: 'visitas_para_revisar', ok: true, link: '/s/review' },
      { name: 'personas', ok: true },
      { name: 'novedades', ok: false, link: '/s/issues' },
      { name: 'resultados_por_activador', ok: true, link: 'https://evil.example' },
      { name: 'locales_sin_visitar', ok: true, link: '/s/assign' },
      { name: 'pedidos_de_activacion', ok: true, link: '/s/assign' },
      { name: 'resumen_directorio', ok: true, link: '/s/stores' },
      { name: 'historial_local', ok: true, link: '/stores/x' },
    ])).toEqual([
      { label: 'Ir a Revisión', to: '/s/review' },
      { label: 'Asignarlos en Asignar', to: '/s/assign' },
      { label: 'Abrir el directorio', to: '/s/stores' },
    ])
    expect(answerActions(null)).toEqual([])
  })
})
