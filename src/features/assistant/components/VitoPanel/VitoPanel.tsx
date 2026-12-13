import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useRouterState } from '@tanstack/react-router'
import { Eye, Maximize2, SquarePen, X } from 'lucide-react'
import { contextLabel, contextPrompt, screenContext } from '@/domain/vito-context'
import { useWorkContext } from '@/features/workday/context'
import { conversationsQuery } from '@/features/assistant/api'
import { useVitoChat } from '@/features/assistant/useVitoChat'
import { useVitoPanel } from '@/features/assistant/vito-panel'
import { ChatThread } from '@/features/assistant/components/ChatThread'
import { Composer } from '@/features/assistant/components/Composer'
import { Usage } from '@/features/assistant/components/Usage'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import styles from './VitoPanel.module.scss'

/**
 * Vito beside the screen (computer): the same chat as its page, knowing what the person is
 * looking at. The chip says it ("Mirando: esta jornada"); a tap on its × asks without it.
 */
export function VitoPanel() {
  const panel = useVitoPanel()
  const ctx = useWorkContext()
  const companyId = ctx?.companyId ?? ''
  const location = useRouterState({ select: (r) => ({ path: r.location.pathname, search: r.location.search as Record<string, unknown> }) })
  const screen = screenContext(location.path, location.search)
  const screenKey = screen ? JSON.stringify(screen) : ''
  // The chip can be dropped for one screen; a new screen brings it back.
  const [dropped, setDropped] = useState<string | null>(null)
  const context = screen && dropped !== screenKey ? screen : null
  const list = useQuery({ ...conversationsQuery(companyId), enabled: Boolean(companyId && panel?.open) })
  const chat = useVitoChat({ companyId, conversation: panel?.conversation ?? null, onConversation: (id) => panel?.setConversation(id), context })

  useEffect(() => {
    if (!panel?.open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') panel.hide() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [panel])

  if (!panel?.open || location.path.startsWith('/s/vito')) return null
  const conversation = panel.conversation
  const title = list.data?.find((c) => c.id === conversation)?.title
  const empty = !chat.messages.length && !chat.pending && !chat.failure

  return (
    <aside className={styles.panel} aria-label="Vito">
      <header className={styles.head}>
        <VitoMark size="xs" />
        <p className={styles.title}>{conversation ? title ?? 'Conversación' : 'Vito'}</p>
        {conversation ? (
          <button type="button" className={styles.icon} aria-label="Nueva conversación" disabled={Boolean(chat.pending)} onClick={() => { chat.reset(); panel.setConversation(null) }}>
            <SquarePen size={18} aria-hidden />
          </button>
        ) : null}
        <Link to="/s/vito" search={conversation ? { c: conversation } : {}} className={styles.icon} aria-label="Abrir en pantalla completa" title="Abrir en pantalla completa">
          <Maximize2 size={17} aria-hidden />
        </Link>
        <button type="button" className={styles.icon} aria-label="Cerrar Vito" onClick={panel.hide}><X size={19} aria-hidden /></button>
      </header>

      <div className={styles.body}>
        {empty ? (
          <div className={styles.hello}>
            <VitoMark size="md" />
            <p className={styles.helloText}>{contextPrompt(context)}</p>
          </div>
        ) : (
          <ChatThread messages={chat.messages} pending={chat.pending} failure={chat.failure} busy={chat.busy}
            onAsk={(text, replace) => void chat.send(text, replace)} onRate={chat.rate} />
        )}
      </div>

      <footer className={styles.foot}>
        {context ? (
          <p className={styles.chip}>
            <Eye size={14} aria-hidden />
            <span>Mirando: <b>{contextLabel(context)}</b></span>
            <button type="button" className={styles.chipClose} aria-label="Preguntar sin tener en cuenta esta pantalla" onClick={() => setDropped(screenKey)}>
              <X size={14} aria-hidden />
            </button>
          </p>
        ) : null}
        <Composer key={panel.question?.seq ?? 0} initial={panel.question?.text ?? null} busy={chat.busy} onSend={(q) => void chat.send(q)} />
        <Usage usage={chat.usage} />
      </footer>
    </aside>
  )
}
