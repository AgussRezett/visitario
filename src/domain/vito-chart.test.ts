import { describe, expect, it } from 'vitest'
import { formatNumber, niceMax, parseChart } from './vito-chart'

describe('parseChart', () => {
  it('reads Vito’s Spanish keys', () => {
    expect(parseChart('{"tipo":"barras","titulo":"Activaciones","etiquetas":["Agustín","Diego"],"series":[{"nombre":"Activaciones","valores":[66,49]}]}')).toEqual({
      type: 'bar', title: 'Activaciones', labels: ['Agustín', 'Diego'], series: [{ name: 'Activaciones', values: [66, 49] }],
    })
    expect(parseChart('{"tipo":"lineas","etiquetas":["1/12","2/12"],"series":[{"valores":[3,5]}]}')).toMatchObject({ type: 'line', title: null, series: [{ name: 'Serie 1' }] })
  })
  it('draws nothing it cannot trust', () => {
    expect(parseChart('no es json')).toBeNull()
    expect(parseChart('{"tipo":"torta","etiquetas":["a"],"series":[{"valores":[1]}]}')).toBeNull()
    expect(parseChart('{"tipo":"barras","etiquetas":["a","b"],"series":[{"valores":[1]}]}')).toBeNull()
    expect(parseChart('{"tipo":"barras","etiquetas":["a"],"series":[{"valores":["1"]}]}')).toBeNull()
    expect(parseChart(JSON.stringify({ tipo: 'barras', etiquetas: Array.from({ length: 16 }, (_, i) => `x${i}`), series: [{ valores: Array(16).fill(1) }] }))).toBeNull()
    expect(parseChart(JSON.stringify({ tipo: 'barras', etiquetas: ['a'], series: [1, 2, 3, 4].map(() => ({ valores: [1] })) }))).toBeNull()
  })
  it('rounds the axis and writes numbers the Argentine way', () => {
    expect([0, 7, 49, 66, 115, 2300].map(niceMax)).toEqual([1, 10, 50, 100, 200, 2500])
    expect(formatNumber(12345.67)).toBe('12.345,7')
  })
})
