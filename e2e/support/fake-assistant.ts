import type { Route } from '@playwright/test'
import type { FakeState, Row } from './fake-state'

interface Ctx {
  path: string
  state: FakeState
  route: Route
  json: (body: unknown, status?: number) => Promise<void>
  body: () => Row
}

/**
 * Vito, scripted: the conversations and messages tables, and the assistant function answering
 * as a stream (a tool at work, then the answer from `state.vitoAnswers`, in order). An answer
 * 'ERROR' fails like the provider would (the question stays saved, with no answer); `replace`
 * takes out the question it replaces and what came after it.
 */
export async function handleAssistant({ path, state, route, json, body }: Ctx): Promise<true | undefined> {
  const chats = (state.vitoChats ??= [])
  const messages = (state.vitoMessages ??= [])
  if (path.endsWith('/rpc/assistant_quota')) {
    await json([state.vitoQuota ?? { month_used: 120, month_limit: 2000, my_today: 3, my_daily_limit: 40 }])
    return true
  }
  if (path.endsWith('/rpc/company_assistant_usage')) {
    await json({ people: [{ name: 'Agustín Rezett', month: 12, today: 3 }], cost_micro_usd: 4200 })
    return true
  }
  if (path.endsWith('/rpc/rate_assistant_answer')) {
    const { p_message, p_value } = body() as { p_message: number; p_value: number | null }
    const m = messages.find((x) => Number(x.id) === p_message)
    if (m) m.feedback = p_value
    ;(state.vitoRatings ??= []).push({ message: p_message, value: p_value })
    await json(null)
    return true
  }
  if (path.endsWith('/assistant_conversation')) {
    if (route.request().method() === 'PATCH') {
      const id = new URL(route.request().url()).searchParams.get('id')?.replace('eq.', '')
      const chat = chats.find((c) => c.id === id)
      if (chat) Object.assign(chat, body())
      await json(chat ? [chat] : [])
      return true
    }
    await json(chats.filter((c) => !c.deleted_at).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))))
    return true
  }
  if (path.endsWith('/assistant_message')) {
    const id = new URL(route.request().url()).searchParams.get('conversation_id')?.replace('eq.', '')
    await json(messages.filter((m) => m.conversation_id === id))
    return true
  }
  if (!path.endsWith('/functions/v1/assistant')) return undefined
  const b = body()
  ;(state.vitoAsked ??= []).push(b)
  const id = (b.conversation as string | null) ?? `00000000-0000-4000-8000-00000000000${chats.length + 1}`
  if (!b.conversation) chats.push({ id, title: String(b.message).slice(0, 60), updated_at: new Date().toISOString() })
  if (b.replace) {
    for (let i = messages.length - 1; i >= 0; i--) if (messages[i]?.conversation_id === id && Number(messages[i]?.id) >= Number(b.replace)) messages.splice(i, 1)
  }
  // An answer is its text, or its text with the lookups Vito did (for the action buttons).
  const next_ = state.vitoAnswers?.shift() ?? 'Listo.'
  const answer = typeof next_ === 'string' ? next_ : next_.text
  const tools = typeof next_ === 'string' ? [{ name: 'equipo_del_dia', ok: true }] : next_.tools
  const next = () => Math.max(0, ...messages.map((m) => Number(m.id))) + 1
  const question = next()
  messages.push({ id: question, conversation_id: id, role: 'user', content: b.message })
  const failed = answer === 'ERROR'
  if (!failed) messages.push({ id: next(), conversation_id: id, role: 'assistant', content: answer, tools, feedback: null })
  const events = [
    ['conversation', { id, question }],
    ['tool', { name: 'equipo_del_dia', label: 'Mirando cómo viene el equipo…' }],
    failed ? ['error', { code: 'ai_failed' }] : ['answer', { id: question + 1, text: answer }],
    ['done', {}],
  ]
  await route.fulfill({
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' },
    body: events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(''),
  })
  return true
}
