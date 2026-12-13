import { queryOptions } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface AiUsage {
  /** Who used it this month, most first. */
  people: { name: string; month: number; today: number }[]
  /** Captures per day this month (only days with some). */
  days: { day: string; captures: number }[]
}

/** The company's AI this month, by person and by day (admins only). */
export const companyAiUsageQuery = (companyId: string) =>
  queryOptions({
    queryKey: ['admin', 'ai-usage', companyId],
    queryFn: async (): Promise<AiUsage> => {
      const { data, error } = await supabase.rpc('company_ai_usage', { p_company: companyId })
      if (error) throw error
      const u = (data ?? {}) as Partial<AiUsage>
      return { people: u.people ?? [], days: u.days ?? [] }
    },
  })

export interface VitoUsage {
  /** Who asked Vito this month, most first (how many, never what). */
  people: { name: string; month: number; today: number }[]
  /** What the month's answers would cost, in dollars (an estimate). */
  costUsd: number
  /** This month's ratings: answers marked useful and not useful (how many, never which). */
  useful: number
  notUseful: number
}

/** Vito this month, by person (admins only). */
export const companyVitoUsageQuery = (companyId: string) =>
  queryOptions({
    queryKey: ['admin', 'vito-usage', companyId],
    queryFn: async (): Promise<VitoUsage> => {
      const { data, error } = await supabase.rpc('company_assistant_usage', { p_company: companyId })
      if (error) throw error
      const u = (data ?? {}) as { people?: VitoUsage['people']; cost_micro_usd?: number; useful?: number; not_useful?: number }
      return { people: u.people ?? [], costUsd: (u.cost_micro_usd ?? 0) / 1_000_000, useful: u.useful ?? 0, notUseful: u.not_useful ?? 0 }
    },
  })
