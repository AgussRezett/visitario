import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { vitoUsage } from '@/domain/vito-quota'
import type { ScreenContext } from '@/domain/vito-context'
import { ask, assistantKeys, assistantQuotaQuery, messagesQuery, useConversationActions, useRateAnswer } from './api'
import type { Failure, Pending } from './components/ChatThread'

interface Options {
  companyId: string
  /** The conversation open, or null for a new one. */
  conversation: string | null
  /** A new conversation got its id (the page puts it in the URL, the panel keeps it). */
  onConversation: (id: string) => void
  /** The screen it is asked from (the side panel), if any. */
  context?: ScreenContext | null
}

/**
 * One chat with Vito, for the page and the side panel alike: its messages, the question on its
 * way, the last one that failed, the use left, and asking, retrying, editing and rating.
 */
export function useVitoChat({ companyId, conversation, onConversation, context = null }: Options) {
  const client = useQueryClient()
  const messages = useQuery({ ...messagesQuery(conversation ?? ''), enabled: Boolean(conversation) })
  const quota = useQuery({ ...assistantQuotaQuery(companyId), enabled: Boolean(companyId) })
  const actions = useConversationActions(companyId)
  const rate = useRateAnswer(conversation ?? '')
  const [pending, setPending] = useState<Pending | null>(null)
  // The last question that got no answer: why, and whether it was saved (to retry it in place).
  const [failure, setFailure] = useState<Failure | null>(null)

  /** Asks, or asks again in place of an earlier question (`replace`: retrying or editing it). */
  const send = async (text: string, replace: string | null = null) => {
    setFailure(null)
    setPending({ question: text, status: 'Pensando…', replace })
    let chat = conversation
    let saved: string | null = null
    let failed: string | null = null
    await ask({ companyId, conversationId: conversation, message: text, replace, context }, (e) => {
      if (e.type === 'conversation') {
        saved = e.question
        if (e.id !== chat) {
          chat = e.id
          onConversation(e.id)
        }
      } else if (e.type === 'tool') setPending((p) => (p ? { ...p, status: e.label } : p))
      else if (e.type === 'error') failed = e.code
    }).catch(() => { failed = 'ai_failed' })
    if (chat) await client.invalidateQueries({ queryKey: assistantKeys.messages(chat) })
    await Promise.all([actions.refresh(), client.invalidateQueries({ queryKey: assistantKeys.quota(companyId) })])
    if (failed) setFailure({ code: failed, question: text, saved })
    setPending(null)
  }

  const usage = quota.data ? vitoUsage(quota.data) : null
  // Used up (the day, the month or the plan): nothing to send until it comes back.
  const closed = Boolean(usage?.closed)
  return {
    messages: conversation ? messages.data ?? [] : [],
    pending,
    failure,
    usage,
    busy: Boolean(pending) || !companyId || closed,
    send,
    rate: (id: string, value: 1 | -1 | null) => rate.mutate({ id, value }),
    /** Forgets the last failure (opening another conversation). */
    reset: () => setFailure(null),
    actions,
  }
}
