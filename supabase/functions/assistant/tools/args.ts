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
