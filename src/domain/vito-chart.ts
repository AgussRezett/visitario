// A chart Vito asks for, written in its answer as a ```chart block of JSON. Checked strictly:
// what does not fit is not drawn (and never shown as code).

export interface ChartSpec {
  type: 'bar' | 'line'
  title: string | null
  labels: string[]
  series: { name: string; values: number[] }[]
}

const MAX_LABELS = { bar: 15, line: 31 }
const MAX_SERIES = 3

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** The chart in a block's text, or null when it is not a valid one. */
export function parseChart(text: string): ChartSpec | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const c = raw as Record<string, unknown>
  const type = c.tipo === 'barras' || c.type === 'bar' ? 'bar' : c.tipo === 'lineas' || c.tipo === 'líneas' || c.type === 'line' ? 'line' : null
  if (!type) return null
  const labelsRaw = c.etiquetas ?? c.labels
  if (!Array.isArray(labelsRaw) || !labelsRaw.length || labelsRaw.length > MAX_LABELS[type]) return null
  const labels = labelsRaw.map((l) => (typeof l === 'number' ? String(l) : str(l, 40)))
  if (labels.some((l) => l === null)) return null
  const seriesRaw = c.series
  if (!Array.isArray(seriesRaw) || !seriesRaw.length || seriesRaw.length > MAX_SERIES) return null
  const series: ChartSpec['series'] = []
  for (const s of seriesRaw) {
    if (!s || typeof s !== 'object') return null
    const values = (s as Record<string, unknown>).valores ?? (s as Record<string, unknown>).values
    if (!Array.isArray(values) || values.length !== labels.length || !values.every((v) => typeof v === 'number' && Number.isFinite(v))) return null
    series.push({ name: str((s as Record<string, unknown>).nombre ?? (s as Record<string, unknown>).name, 40) ?? `Serie ${series.length + 1}`, values: values as number[] })
  }
  return { type, title: str(c.titulo ?? c.title, 80), labels: labels as string[], series }
}

/** A round top for the axis: 1, 2, 2.5 or 5 times a power of ten, at or above the max. */
export function niceMax(max: number): number {
  if (max <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(max))
  return ([1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= max) ?? 10 * power)
}

/** 12345.6 → "12.345,6"; whole numbers without decimals. */
export const formatNumber = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })
