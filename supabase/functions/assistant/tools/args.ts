// Checking the model's arguments by hand: small and strict (no library in the function).
import type { Parsed } from './types.ts'

const DATE = /^\d{4}-\d{2}-\d{2}$/

export const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

/** An optional date YYYY-MM-DD; a real one. */
export function optionalDate(v: unknown): Parsed<string | null> {
  if (v === undefined || v === null || v === '') return { ok: true, value: null }
  if (typeof v !== 'string' || !DATE.test(v) || Number.isNaN(Date.parse(`${v}T12:00:00Z`))) return { ok: false, error: 'La fecha va como AAAA-MM-DD.' }
  return { ok: true, value: v }
}

/** A text between 1 and `max` characters. */
export function text(v: unknown, max: number, name: string): Parsed<string> {
  if (typeof v !== 'string' || !v.trim()) return { ok: false, error: `Falta ${name}.` }
  return { ok: true, value: v.trim().slice(0, max) }
}

/** A whole number in a range, or the default. */
export function int(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** An id that came from a tool's result (never made up: it must look like one). */
export function id(v: unknown, name: string): Parsed<string> {
  return typeof v === 'string' && UUID.test(v) ? { ok: true, value: v.toLowerCase() } : { ok: false, error: `Falta ${name} (el id que trajo otra herramienta).` }
}

/** One of the allowed values, or the default. */
export function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/** A period: `desde`/`hasta` as given, else the last `days` days up to today. At most a year. */
export function period(a: Record<string, unknown> | null, today: string, days = 30): Parsed<{ from: string; to: string }> {
  const from = optionalDate(a?.desde)
  const to = optionalDate(a?.hasta)
  if (!from.ok) return from
  if (!to.ok) return to
  const end = to.value ?? today
  const start = from.value ?? shift(end, -(days - 1))
  if (start > end) return { ok: false, error: '"desde" va antes que "hasta".' }
  if (Date.parse(end) - Date.parse(start) > 366 * 86_400_000) return { ok: false, error: 'Como mucho un año por consulta.' }
  return { ok: true, value: { from: start, to: end } }
}

export { shift as addDays }
