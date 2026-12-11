import { useEffect, useRef } from 'react'
import type { ChatMessage } from '@/features/assistant/api'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { VitoText } from '@/features/assistant/components/VitoText'
import styles from './ChatThread.module.scss'

interface ChatThreadProps {
  messages: ChatMessage[]
  /** The question on its way and what Vito is doing for it (null: nothing pending). */
  pending: { question: string; status: string } | null
}

/** The conversation, oldest first; it stays scrolled to the latest. */
export function ChatThread({ messages, pending }: ChatThreadProps) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' })
  }, [messages.length, pending?.status])

  return (
    <ol className={styles.thread} aria-label="Conversación con Vito">
      {messages.map((m) => (
        <li key={m.id} className={m.role === 'user' ? styles.user : styles.vito}>
          {m.role === 'user' ? (
            <p className={styles.bubble}>{m.content}</p>
          ) : (
            <>
              <VitoMark size="sm" />
              <div className={styles.answer}><VitoText text={m.content} /></div>
            </>
          )}
        </li>
      ))}
      {pending ? (
        <>
          <li className={styles.user}><p className={styles.bubble}>{pending.question}</p></li>
          <li className={styles.vito}>
            <VitoMark size="sm" thinking />
            <p className={styles.status} role="status">{pending.status}</p>
          </li>
        </>
      ) : null}
      <div ref={end} />
    </ol>
  )
}
