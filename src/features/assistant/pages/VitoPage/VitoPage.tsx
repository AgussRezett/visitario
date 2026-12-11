import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { History, Plus } from 'lucide-react'
import { Banner } from '@/ui/Banner'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { useConfirm } from '@/ui/ConfirmDialog'
import { useWorkContext } from '@/features/workday/context'
import { ASK_ERRORS, ask, assistantKeys, conversationsQuery, messagesQuery, useConversationActions } from '@/features/assistant/api'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { ChatThread } from './ChatThread'
import { Composer } from './Composer'
import { ConversationList } from './ConversationList'
import styles from './VitoPage.module.scss'

const SUGGESTIONS = ['¿Cómo viene el equipo hoy?', '¿Quién tiene visitas para corregir?', '¿Cómo terminó el equipo ayer?', 'Buscá el local de Cabildo 2280']

/** Talking with Vito: the conversations at the side (in a sheet on the phone), the chat, the question. */
export function VitoPage({ conversation, question }: { conversation: string | null; question: string | null }) {
  const ctx = useWorkContext()
  const companyId = ctx?.companyId ?? ''
  const navigate = useNavigate()
  const client = useQueryClient()
  const list = useQuery({ ...conversationsQuery(companyId), enabled: Boolean(companyId) })
  const messages = useQuery({ ...messagesQuery(conversation ?? ''), enabled: Boolean(conversation) })
  const actions = useConversationActions(companyId)
  const { confirm, dialog } = useConfirm()
  const [pending, setPending] = useState<{ question: string; status: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)

  const open = (id: string | null) => {
    setListOpen(false)
    setError(null)
    void navigate({ to: '/s/vito', search: id ? { c: id } : {} })
  }

  const send = async (question: string) => {
    setError(null)
    setPending({ question, status: 'Pensando…' })
    let chat = conversation
    await ask({ companyId, conversationId: conversation, message: question }, (e) => {
      if (e.type === 'conversation' && e.id !== chat) {
        chat = e.id
        void navigate({ to: '/s/vito', search: { c: e.id }, replace: true })
      } else if (e.type === 'tool') setPending((p) => (p ? { ...p, status: e.label } : p))
      else if (e.type === 'error') setError(ASK_ERRORS[e.code] ?? ASK_ERRORS.ai_failed ?? '')
    }).catch(() => setError(ASK_ERRORS.ai_failed ?? ''))
    if (chat) await client.invalidateQueries({ queryKey: assistantKeys.messages(chat) })
    await actions.refresh()
    setPending(null)
  }

  const remove = async (id: string) => {
    const ok = await confirm({ title: '¿Borrar esta conversación?', description: 'Se borra para siempre.', confirmLabel: 'Borrar', tone: 'danger' })
    if (!ok) return
    await actions.remove(id)
    if (id === conversation) open(null)
  }

  const shown = conversation ? messages.data ?? [] : []
  const empty = !shown.length && !pending
  const conversations = (
    <ConversationList conversations={list.data ?? []} current={conversation} onOpen={open} onRemove={(id) => void remove(id)} />
  )

  return (
    <div className={styles.page}>
      <aside className={styles.side}>{conversations}</aside>
      <section className={styles.chat} aria-label="Chat con Vito">
        <header className={styles.head}>
          <VitoMark />
          <div className={styles.who}>
            <h1 className={styles.title}>Vito</h1>
            <p className={styles.tagline}>Tu asistente de {ctx?.companyName || 'Visitario'}</p>
          </div>
          <div className={styles.headActions}>
            <Button variant="ghost" size="md" className={styles.history} aria-label="Conversaciones" onClick={() => setListOpen(true)}><History size={20} aria-hidden /></Button>
            <Button variant="ghost" size="md" aria-label="Nueva conversación" onClick={() => open(null)} disabled={!conversation && !pending}><Plus size={20} aria-hidden /></Button>
          </div>
        </header>

        <div className={styles.body}>
          {empty ? (
            <div className={styles.hello}>
              <VitoMark size="lg" />
              <p className={styles.helloTitle}>Hola{ctx?.firstName ? `, ${ctx.firstName}` : ''}. Soy Vito.</p>
              <p className={styles.helloText}>Conozco el día a día de {ctx?.companyName || 'tu empresa'} en Visitario. Preguntame por tu equipo, tus jornadas o tus locales.</p>
              <ul className={styles.suggestions} aria-label="Para empezar">
                {SUGGESTIONS.map((s) => (
                  <li key={s}><button type="button" className={styles.suggestion} onClick={() => void send(s)}>{s}</button></li>
                ))}
              </ul>
            </div>
          ) : (
            <ChatThread messages={shown} pending={pending} />
          )}
          {error ? <Banner tone="error">{error}</Banner> : null}
        </div>

        <footer className={styles.foot}>
          <Composer key={question ?? ''} initial={question} busy={Boolean(pending) || !companyId} onSend={(q) => void send(q)} />
          <p className={styles.note}>Vito puede equivocarse: revisá los datos importantes en su pantalla.</p>
        </footer>
      </section>

      <Sheet open={listOpen} onClose={() => setListOpen(false)} title="Conversaciones">{conversations}</Sheet>
      {dialog}
    </div>
  )
}
