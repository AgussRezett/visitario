import { quotaLeft, type AiQuota } from './ai-quota'

/**
 * Vito's questions left: the company's month (set by Visitario) and the person's day (set by
 * the company admin), whichever is closer. Same shape as the captures' quota, its own count.
 */
export type VitoQuota = AiQuota

export interface VitoQuotaView {
  /** One short line under the question box. */
  text: string
  /** Questions left now (0: closed). */
  left: number
  /** Share used of the closer limit, 0 to 100, for the small bar (null: no limit to show). */
  used: number | null
  /** Few left: the line stands out. */
  low: boolean
}

const questions = (n: number) => `${n} ${n === 1 ? 'pregunta' : 'preguntas'}`

export function vitoQuota(q: VitoQuota): VitoQuotaView {
  const { left, by } = quotaLeft(q)
  if (by === 'plan') return { text: 'Vito no está incluido en el plan de tu empresa.', left: 0, used: null, low: true }
  if (!left) {
    const text = by === 'day' ? 'Ya usaste tus preguntas de hoy: mañana se renuevan.' : 'Tu empresa usó las preguntas a Vito del mes: se renuevan el 1.'
    return { text, left: 0, used: 100, low: true }
  }
  const limit = by === 'day' ? q.myDailyLimit ?? 0 : q.monthLimit
  const used = limit > 0 && Number.isFinite(limit) ? Math.min(100, Math.round(((limit - left) / limit) * 100)) : null
  const text = by === 'day'
    ? `Te ${left === 1 ? 'queda' : 'quedan'} ${questions(left)} hoy`
    : `${left === 1 ? 'Queda' : 'Quedan'} ${questions(left)} este mes en tu empresa`
  return { text, left, used, low: left <= Math.max(3, Math.ceil(limit * 0.15)) }
}
