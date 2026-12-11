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
 * as a stream (a tool at work, then the answer from `state.vitoAnswers`, in order).
 */
export async function handleAssistant({ path, state, route, json, body }: Ctx): Promise<true | undefined> {
  const chats = (state.vitoChats ??= [])
  const messages = (state.vitoMessages ??= [])
  if (path.endsWith('/assistant_conversation')) {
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
  const answer = state.vitoAnswers?.shift() ?? 'Listo.'
  messages.push({ id: messages.length + 1, conversation_id: id, role: 'user', content: b.message })
  messages.push({ id: messages.length + 1, conversation_id: id, role: 'assistant', content: answer })
  const events = [
    ['conversation', { id }],
    ['tool', { name: 'equipo_del_dia', label: 'Mirando cómo viene el equipo…' }],
    ['answer', { id: messages.length, text: answer }],
    ['done', {}],
  ]
  await route.fulfill({
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' },
    body: events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(''),
  })
  return true
}
