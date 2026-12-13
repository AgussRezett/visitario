import { useState } from 'react'
import clsx from 'clsx'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { History, SquarePen, Trash2 } from 'lucide-react'
import { Sheet } from '@/ui/Sheet'
import { useConfirm } from '@/ui/ConfirmDialog'
import { useWorkContext } from '@/features/workday/context'
import { conversationsQuery } from '@/features/assistant/api'
import { useVitoChat } from '@/features/assistant/useVitoChat'
import { greeting } from '@/domain/vito-ui'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { ChatThread } from '@/features/assistant/components/ChatThread'
import { Composer } from '@/features/assistant/components/Composer'
import { ConversationList } from './ConversationList'
import { Usage } from '@/features/assistant/components/Usage'
import styles from './VitoPage.module.scss'

const argentinaHour = () => Number(new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: 'numeric', hourCycle: 'h23' }))

/**
 * Talking with Vito. A new chat is a greeting with the question box in the middle; once it
 * starts, the conversation fills the space and the box goes down. The conversations are at the
 * side when there are any (in a sheet on the phone). No header repeating who Vito is.
 */
export function VitoPage({ conversation, question }: { conversation: string | null; question: string | null }) {
  const ctx = useWorkContext()
  const companyId = ctx?.companyId ?? ''
  const navigate = useNavigate()
  const list = useQuery({ ...conversationsQuery(companyId), enabled: Boolean(companyId) })
  const chat = useVitoChat({
    companyId, conversation,
    onConversation: (id) => void navigate({ to: '/s/vito', search: { c: id }, replace: true }),
  })
  const { actions, pending, failure, usage, busy } = chat
  const { confirm, dialog } = useConfirm()
  const [listOpen, setListOpen] = useState(false)

  const open = (id: string | null) => {
    setListOpen(false)
    chat.reset()
    void navigate({ to: '/s/vito', search: id ? { c: id } : {} })
  }
  const send = chat.send

  const remove = async (id: string) => {
    const ok = await confirm({ title: '¿Borrar esta conversación?', description: 'Se borra para siempre.', confirmLabel: 'Borrar', tone: 'danger' })
    if (!ok) return
    await actions.remove(id)
    if (id === conversation) open(null)
  }

  const conversations = list.data ?? []
  const current = conversations.find((c) => c.id === conversation)
  const shown = chat.messages
  const fresh = !conversation && !pending && !failure
  const conversationList = (
    <ConversationList conversations={conversations} current={conversation} onOpen={open} onRemove={(id) => void remove(id)} />
  )

  const hasList = conversations.length > 0
  const composer = (
    <>
      <Composer key={question ?? ''} initial={question} busy={busy} onSend={(q) => void send(q)} />
      <Usage usage={usage} />
    </>
  )

  return (
    <div className={clsx(styles.page, hasList && styles.withList)}>
      {hasList ? <aside className={styles.side}>{conversationList}</aside> : null}
      <section className={styles.chat} aria-label="Chat con Vito">
        {conversation || hasList ? (
          // Only what helps: the conversation's name and its actions; on a new chat, just the way to the others (phone).
          <header className={clsx(styles.bar, !conversation && styles.phoneOnly)}>
            {conversation ? <h1 className={styles.title}>{current?.title ?? 'Conversación'}</h1> : <span className={styles.title} />}
            <div className={styles.barActions}>
              {hasList ? (
                <button type="button" className={clsx(styles.icon, styles.phone)} aria-label="Conversaciones" onClick={() => setListOpen(true)}><History size={20} aria-hidden /></button>
              ) : null}
              {conversation ? (
                <>
                  <button type="button" className={styles.icon} aria-label="Borrar esta conversación" disabled={Boolean(pending)} onClick={() => void remove(conversation)}><Trash2 size={19} aria-hidden /></button>
                  <button type="button" className={clsx(styles.icon, styles.phone)} aria-label="Nueva conversación" disabled={Boolean(pending)} onClick={() => open(null)}><SquarePen size={19} aria-hidden /></button>
                </>
              ) : null}
            </div>
          </header>
        ) : null}

        {fresh ? (
          <div className={styles.start}>
            <div className={styles.hello}>
              <VitoMark size="lg" />
              <h1 className={styles.helloTitle}>{greeting(argentinaHour())}{ctx?.firstName ? `, ${ctx.firstName}` : ''}</h1>
              <p className={styles.helloText}>¿Qué querés saber hoy de {ctx?.companyName || 'tu empresa'}?</p>
            </div>
            <div className={styles.startBox}>{composer}</div>
          </div>
        ) : (
          <>
            <div className={styles.body}>
              <div className={styles.content}>
                <ChatThread messages={shown} pending={pending} failure={failure} busy={busy}
                  onAsk={(text, replace) => void send(text, replace)} onRate={chat.rate} />
              </div>
            </div>
            <footer className={styles.foot}>{composer}</footer>
          </>
        )}
      </section>

      <Sheet open={listOpen} onClose={() => setListOpen(false)} title="Conversaciones">{conversationList}</Sheet>
      {dialog}
    </div>
  )
}
