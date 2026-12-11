import type { AiQuota } from './ai-quota'

/**
 * Vito's use, as a share: the person's day (limit set by the company admin) and the company's
 * month (set by Visitario). A chat is not a count of questions, so the person sees percentages.
 */
export type VitoQuota = AiQuota

/** A limit's share, in whole percents. */
export interface UsageShare {
  used: number
  left: number
}

export interface VitoUsageView {
  /** The share used of whichever limit is closer: what the small ring shows. */
  percent: number
  /** Null: no daily limit per person. */
  day: UsageShare | null
  month: UsageShare
  /** Why Vito is closed now, if it is. */
  closed: 'plan' | 'day' | 'month' | null
}

const share = (used: number, limit: number): UsageShare => {
  const pct = limit > 0 ? Math.min(100, Math.max(0, Math.round((used / limit) * 100))) : 100
  // Never show 100 % used while something is left, nor 0 % once something was used.
  const shown = used > 0 && used < limit ? Math.min(99, Math.max(1, pct)) : pct
  return { used: shown, left: 100 - shown }
}

export function vitoUsage(q: VitoQuota): VitoUsageView {
  const month = share(q.monthUsed, q.monthLimit)
  const day = q.myDailyLimit == null ? null : share(q.myToday, q.myDailyLimit)
  const closed = q.monthLimit <= 0 ? 'plan'
    : q.monthUsed >= q.monthLimit ? 'month'
      : q.myDailyLimit != null && q.myToday >= q.myDailyLimit ? 'day' : null
  return { percent: Math.max(month.used, day?.used ?? 0), day, month, closed }
}

/** Why it is closed, and when it opens again. */
export const CLOSED_TEXT: Record<NonNullable<VitoUsageView['closed']>, string> = {
  plan: 'Vito no está incluido en el plan de tu empresa.',
  day: 'Llegaste al uso de hoy. Se renueva mañana a las 00:00.',
  month: 'Tu empresa llegó al uso del mes. Se renueva el 1.',
}
