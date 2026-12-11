import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { History, SquarePen, Trash2 } from 'lucide-react'
import { Sheet } from '@/ui/Sheet'
import { useConfirm } from '@/ui/ConfirmDialog'
import { useWorkContext } from '@/features/workday/context'
import { ask, assistantKeys, assistantQuotaQuery, conversationsQuery, messagesQuery, useConversationActions } from '@/features/assistant/api'
import { vitoUsage } from '@/domain/vito-quota'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { ChatThread, type Failure, type Pending } from './ChatThread'
import { Composer } from './Composer'
import { ConversationList } from './ConversationList'
import { Usage } from './Usage'
import styles from './VitoPage.module.scss'

// What Vito is good for: a few lines to read, not buttons to press.
const TIPS = [
  'Preguntale como a un compañero: por tu equipo, una jornada, un local o un vendedor.',
  'Pedile resúmenes, comparaciones o lo que quedó pendiente, del día que quieras.',
  'Cuando te nombre una pantalla, tocá el link para ir directo.',
]

/** Talking with Vito: the conversations at the side (in a sheet on the phone), the chat, the question. */
export function VitoPage({ conversation, question }: { conversation: string | null; question: string | null }) {
  const ctx = useWorkContext()
  const companyId = ctx?.companyId ?? ''
  const navigate = useNavigate()
  const client = useQueryClient()
  const list = useQuery({ ...conversationsQuery(companyId), enabled: Boolean(companyId) })
  const messages = useQuery({ ...messagesQuery(conversation ?? ''), enabled: Boolean(conversation) })
  const quota = useQuery({ ...assistantQuotaQuery(companyId), enabled: Boolean(companyId) })
  const actions = useConversationActions(companyId)
  const { confirm, dialog } = useConfirm()
  const [pending, setPending] = useState<Pending | null>(null)
  // The last question that got no answer: why, and whether it was saved (to retry it in place).
  const [failure, setFailure] = useState<Failure | null>(null)
  const [listOpen, setListOpen] = useState(false)

  const open = (id: string | null) => {
    setListOpen(false)
    setFailure(null)
    void navigate({ to: '/s/vito', search: id ? { c: id } : {} })
  }

  /** Asks, or asks again in place of an earlier question (`replace`: retrying or editing it). */
  const send = async (text: string, replace: string | null = null) => {
    setFailure(null)
    setPending({ question: text, status: 'Pensando…', replace })
    let chat = conversation
    let saved: string | null = null
    let failed: string | null = null
    await ask({ companyId, conversationId: conversation, message: text, replace }, (e) => {
      if (e.type === 'conversation') {
        saved = e.question
        if (e.id !== chat) {
          chat = e.id
          void navigate({ to: '/s/vito', search: { c: e.id }, replace: true })
        }
      } else if (e.type === 'tool') setPending((p) => (p ? { ...p, status: e.label } : p))
      else if (e.type === 'error') failed = e.code
    }).catch(() => { failed = 'ai_failed' })
    if (chat) await client.invalidateQueries({ queryKey: assistantKeys.messages(chat) })
    await Promise.all([actions.refresh(), client.invalidateQueries({ queryKey: assistantKeys.quota(companyId) })])
    if (failed) setFailure({ code: failed, question: text, saved })
    setPending(null)
  }

  const remove = async (id: string) => {
    const ok = await confirm({ title: '¿Borrar esta conversación?', description: 'Se borra para siempre.', confirmLabel: 'Borrar', tone: 'danger' })
    if (!ok) return
    await actions.remove(id)
    if (id === conversation) open(null)
  }

  const conversations = list.data ?? []
  const current = conversations.find((c) => c.id === conversation)
  const shown = conversation ? messages.data ?? [] : []
  const fresh = !conversation && !pending && !failure
  const usage = quota.data ? vitoUsage(quota.data) : null
  // Used up (the day, the month or the plan): nothing to send until it comes back.
  const closed = Boolean(usage?.closed)
  const busy = Boolean(pending) || !companyId || closed
  const conversationList = (
    <ConversationList conversations={conversations} current={conversation} onOpen={open} onRemove={(id) => void remove(id)} />
  )

  return (
    <div className={styles.page}>
      <aside className={styles.side}>{conversationList}</aside>
      <section className={styles.chat} aria-label="Chat con Vito">
        <header className={styles.head}>
          <VitoMark size="sm" />
          <div className={styles.who}>
            <h1 className={styles.title}>Vito</h1>
            <p className={styles.subtitle}>{current?.title ?? `Asistente de ${ctx?.companyName || 'Visitario'}`}</p>
          </div>
          <div className={styles.headActions}>
            {conversations.length ? (
              <button type="button" className={styles.history} aria-label="Conversaciones" onClick={() => setListOpen(true)}><History size={20} aria-hidden /></button>
            ) : null}
            {conversation ? (
              <button type="button" className={styles.icon} aria-label="Borrar esta conversación" disabled={Boolean(pending)} onClick={() => void remove(conversation)}><Trash2 size={19} aria-hidden /></button>
            ) : null}
            {!fresh ? (
              <button type="button" className={styles.history} aria-label="Nueva conversación" disabled={Boolean(pending)} onClick={() => open(null)}><SquarePen size={19} aria-hidden /></button>
            ) : null}
          </div>
        </header>

        <div className={styles.body}>
          <div className={styles.content}>
            {fresh ? (
              <div className={styles.hello}>
                <VitoMark size="lg" />
                <p className={styles.helloTitle}>Hola{ctx?.firstName ? `, ${ctx.firstName}` : ''}. Soy Vito.</p>
                <p className={styles.helloText}>Conozco el día a día de {ctx?.companyName || 'tu empresa'} en Visitario. Preguntame por tu equipo, tus jornadas o tus locales.</p>
                <ul className={styles.tips} aria-label="Cómo usarlo">
                  {TIPS.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
            ) : (
              <ChatThread messages={shown} pending={pending} failure={failure} busy={busy}
                onAsk={(text, replace) => void send(text, replace)} />
            )}
          </div>
        </div>

        <footer className={styles.foot}>
          <Composer key={question ?? ''} initial={question} busy={busy} onSend={(q) => void send(q)} />
          <Usage usage={usage} />
        </footer>
      </section>

      <Sheet open={listOpen} onClose={() => setListOpen(false)} title="Conversaciones">{conversationList}</Sheet>
      {dialog}
    </div>
  )
}
