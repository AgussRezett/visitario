import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { env } from '@/lib/env'
import type { VitoQuota } from '@/domain/vito-quota'
import type { ScreenContext } from '@/domain/vito-context'

export interface Conversation {
  id: string
  title: string
  updatedAt: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** What Vito looked up for this answer (said in plain words under it, and its screens as buttons). */
  tools?: { name: string; ok: boolean; link?: string }[] | null
  /** The person's rating of an answer: 1 useful, -1 not, null not rated. */
  feedback?: number | null
}

export const assistantKeys = {
  all: ['assistant'] as const,
  conversations: (companyId: string) => ['assistant', 'conversations', companyId] as const,
  messages: (conversationId: string) => ['assistant', 'messages', conversationId] as const,
  quota: (companyId: string) => ['assistant', 'quota', companyId] as const,
}

/** Vito's questions left for me: the company's month and my day. */
export const assistantQuotaQuery = (companyId: string) =>
  queryOptions({
    queryKey: assistantKeys.quota(companyId),
    queryFn: async (): Promise<VitoQuota | null> => {
      const { data, error } = await supabase.rpc('assistant_quota', { p_company: companyId })
      if (error) throw error
      const q = data?.[0]
      return q ? { monthUsed: q.month_used, monthLimit: q.month_limit, myToday: q.my_today, myDailyLimit: q.my_daily_limit } : null
    },
  })

/** The person's conversations with Vito in the company, latest first. */
export const conversationsQuery = (companyId: string) =>
  queryOptions({
    queryKey: assistantKeys.conversations(companyId),
    queryFn: async (): Promise<Conversation[]> => {
      const { data, error } = await supabase.from('assistant_conversation').select('id, title, updated_at')
        .eq('company_id', companyId).is('deleted_at', null).order('updated_at', { ascending: false }).limit(50)
      if (error) throw error
      return (data ?? []).map((c) => ({ id: c.id, title: c.title ?? 'Conversación', updatedAt: c.updated_at }))
    },
  })

export const messagesQuery = (conversationId: string) =>
  queryOptions({
    queryKey: assistantKeys.messages(conversationId),
    queryFn: async (): Promise<ChatMessage[]> => {
      const { data, error } = await supabase.from('assistant_message').select('id, role, content, tools, feedback')
        .eq('conversation_id', conversationId).is('replaced_at', null).order('id', { ascending: true })
      if (error) throw error
      return (data ?? []).map((m) => ({
        id: String(m.id), role: m.role === 'user' ? 'user' : 'assistant', content: m.content,
        tools: Array.isArray(m.tools) ? (m.tools as { name: string; ok: boolean; link?: string }[]) : null,
        feedback: m.feedback ?? null,
      }))
    },
  })

/** What the server answers, by its error code. */
export const ASK_ERRORS: Record<string, string> = {
  plan: 'Vito no está incluido en el plan de tu empresa.',
  forbidden: 'Vito es para supervisores y administradores.',
  limit_person: 'Llegaste al uso de hoy con Vito. Mañana a las 00:00 se renueva.',
  limit_month: 'Tu empresa llegó al uso de Vito de este mes. Se renueva el 1.',
  limit_platform: 'Por hoy Vito ya no puede responder más: mañana vuelve.',
  not_configured: 'Vito todavía no está activado.',
  not_found: 'Esa conversación ya no está.',
  ai_busy: 'Vito está con mucha gente ahora. Probá de nuevo en un rato.',
  ai_failed: 'Vito no pudo responder. Probá de nuevo.',
  offline: 'Sin conexión: Vito necesita internet.',
}

export type AskEvent =
  | { type: 'conversation'; id: string; question: string | null }
  | { type: 'tool'; label: string }
  | { type: 'answer'; text: string }
  | { type: 'error'; code: string }

/** The server's events (text/event-stream), one by one as they arrive. */
export function readEvents(chunk: string): { events: AskEvent[]; rest: string } {
  const events: AskEvent[] = []
  const parts = chunk.split('\n\n')
  const rest = parts.pop() ?? ''
  for (const part of parts) {
    const name = part.match(/^event: (.+)$/m)?.[1]
    const raw = part.match(/^data: (.*)$/m)?.[1]
    if (!name || raw === undefined) continue
    const data = JSON.parse(raw) as Record<string, unknown>
    if (name === 'conversation') events.push({ type: 'conversation', id: String(data.id), question: data.question == null ? null : String(data.question) })
    else if (name === 'tool') events.push({ type: 'tool', label: String(data.label ?? '') })
    else if (name === 'answer') events.push({ type: 'answer', text: String(data.text ?? '') })
    else if (name === 'error') events.push({ type: 'error', code: String(data.code ?? 'ai_failed') })
  }
  return { events, rest }
}

/** The errors worth trying again (the others, like the day's limit, would fail the same). */
export const RETRYABLE = new Set(['ai_failed', 'ai_busy', 'offline'])

/**
 * Asks Vito; each event (the conversation, a tool at work, the answer) as it comes. `replace`:
 * the question this one takes the place of (retrying or editing it; what came after it goes).
 */
export async function ask(p: { companyId: string; conversationId: string | null; message: string; replace?: string | null; context?: ScreenContext | null }, onEvent: (e: AskEvent) => void) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return onEvent({ type: 'error', code: 'offline' })
  const { data } = await supabase.auth.getSession()
  const res = await fetch(`${env.supabaseUrl}/functions/v1/assistant`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}`, apikey: env.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      company: p.companyId, conversation: p.conversationId, message: p.message, replace: p.replace ? Number(p.replace) : null,
      // On a phone Vito answers with narrower tables.
      device: typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches ? 'phone' : 'computer',
      // The screen it is asked from (the side panel); the server checks it again.
      context: p.context ?? null,
    }),
  }).catch(() => null)
  if (!res) return onEvent({ type: 'error', code: 'offline' })
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    return onEvent({ type: 'error', code: body?.error ?? 'ai_failed' })
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const { events, rest } = readEvents(buffer + decoder.decode(value, { stream: true }))
    buffer = rest
    events.forEach(onEvent)
  }
}

/** Renaming or deleting a conversation (the only changes the app makes to them). */
export function useConversationActions(companyId: string) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: assistantKeys.conversations(companyId) })
  return {
    remove: async (id: string) => {
      const { error } = await supabase.from('assistant_conversation').update({ deleted_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
      await refresh()
    },
    refresh,
  }
}

/** Rates one of Vito's answers (or takes the rating back), right away on screen. */
export function useRateAnswer(conversationId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, value }: { id: string; value: 1 | -1 | null }) => {
      const { error } = await supabase.rpc('rate_assistant_answer', { p_message: Number(id), p_value: value })
      if (error) throw error
    },
    onMutate: ({ id, value }) => {
      const key = assistantKeys.messages(conversationId)
      const before = client.getQueryData<ChatMessage[]>(key)
      client.setQueryData<ChatMessage[]>(key, (list) => list?.map((m) => (m.id === id ? { ...m, feedback: value } : m)))
      return { before }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) client.setQueryData(assistantKeys.messages(conversationId), ctx.before)
    },
  })
}
