import { useEffect, useRef } from 'react'
import { RotateCw } from 'lucide-react'
import { ASK_ERRORS, RETRYABLE, type ChatMessage } from '@/features/assistant/api'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { VitoText } from '@/features/assistant/components/VitoText'
import { Question } from './Question'
import styles from './ChatThread.module.scss'

/** A question on its way: what Vito is doing for it, and the one it replaces (retry, edit). */
export interface Pending {
  question: string
  status: string
  replace: string | null
}

/** A question that got no answer: why, and its id if it was saved (then it is retried in place). */
export interface Failure {
  code: string
  question: string
  saved: string | null
}

interface ChatThreadProps {
  messages: ChatMessage[]
  pending: Pending | null
  failure: Failure | null
  busy: boolean
  /** Ask (again): `replace` is the question it takes the place of, if any. */
  onAsk: (text: string, replace: string | null) => void
}

/** The conversation, oldest first; it follows the latest. */
export function ChatThread({ messages, pending, failure, busy, onAsk }: ChatThreadProps) {
  const end = useRef<HTMLDivElement>(null)
  // While a question is retried or edited, what it replaces is already gone.
  const cut = pending?.replace ? Number(pending.replace) : null
  const shown = cut ? messages.filter((m) => Number(m.id) < cut) : messages
  const last = shown.at(-1)
  // A saved question with no answer after it failed (now or before a reload): it can be retried.
  const unanswered = !pending && last?.role === 'user' ? last : null
  const local = !pending && !unanswered && failure && !failure.saved ? failure : null
  const code = (unanswered && failure?.saved === unanswered.id ? failure.code : null) ?? local?.code ?? 'ai_failed'
  const lastQuestion = [...shown].reverse().find((m) => m.role === 'user')

  const stuck = Boolean(unanswered || local)
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
  }, [shown.length, pending?.status, stuck])

  const failed = (text: string, replace: string | null) => (
    <li className={styles.failed} role="alert">
      <p className={styles.failedText}>{ASK_ERRORS[code] ?? ASK_ERRORS.ai_failed}</p>
      {RETRYABLE.has(code) ? (
        <button type="button" className={styles.retry} disabled={busy} onClick={() => onAsk(text, replace)}>
          <RotateCw size={16} aria-hidden />Reintentar
        </button>
      ) : null}
    </li>
  )

  return (
    <ol className={styles.thread} aria-label="Conversación con Vito">
      {shown.map((m) => (
        m.role === 'user' ? (
          <li key={m.id} className={styles.user}>
            <Question text={m.content} editable={!busy && m.id === lastQuestion?.id} onSend={(text) => onAsk(text, m.id)} />
          </li>
        ) : (
          <li key={m.id} className={styles.vito}>
            <VitoMark size="sm" />
            <div className={styles.answer}><VitoText text={m.content} /></div>
          </li>
        )
      ))}
      {unanswered ? failed(unanswered.content, unanswered.id) : null}
      {local ? (
        <>
          <li className={styles.user}><Question text={local.question} editable={!busy} onSend={(text) => onAsk(text, null)} /></li>
          {failed(local.question, null)}
        </>
      ) : null}
      {pending ? (
        <>
          <li className={styles.user}><Question text={pending.question} editable={false} onSend={() => undefined} /></li>
          <li className={styles.working}>
            <VitoMark size="sm" thinking />
            <p className={styles.status} role="status">
              <span key={pending.status} className={styles.statusText}>{pending.status}</span>
              <span className={styles.dots} aria-hidden><i /><i /><i /></span>
            </p>
          </li>
        </>
      ) : null}
      <div ref={end} className={styles.end} />
    </ol>
  )
}
