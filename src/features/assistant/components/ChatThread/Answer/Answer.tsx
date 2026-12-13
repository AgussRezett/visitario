import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Check, Copy, ThumbsDown, ThumbsUp } from 'lucide-react'
import clsx from 'clsx'
import { answerActions, lookedAt } from '@/domain/vito-ui'
import type { ChatMessage } from '@/features/assistant/api'
import { VitoText } from '@/features/assistant/components/VitoText'
import styles from './Answer.module.scss'

interface AnswerProps {
  message: ChatMessage
  /** Rates the answer (the same value again takes it back). */
  onRate?: (value: 1 | -1 | null) => void
}

/**
 * One of Vito's answers: the text on the page; under it, the screens it is about as buttons
 * to go on, and a quiet row with copy, "¿te sirvió?" and what it looked at.
 */
export function Answer({ message, onRate }: AnswerProps) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(t)
  }, [copied])
  const sources = lookedAt(message.tools)
  const actions = answerActions(message.tools)
  const copy = () => {
    void navigator.clipboard?.writeText(message.content).then(() => setCopied(true), () => undefined)
  }
  const rate = (value: 1 | -1) => onRate?.(message.feedback === value ? null : value)

  return (
    <div className={styles.answer}>
      <VitoText text={message.content} />
      {actions.length ? (
        <div className={styles.actions}>
          {actions.map((a) => (
            // Internal paths only (answerActions checks), opened in the app.
            <Link key={a.to} to={a.to as never} className={styles.action}>{a.label}<ArrowRight size={15} aria-hidden /></Link>
          ))}
        </div>
      ) : null}
      <div className={styles.meta}>
        <button type="button" className={styles.tool} onClick={copy} aria-label={copied ? 'Copiado' : 'Copiar la respuesta'}>
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
          <span className={styles.toolText}>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
        {onRate ? (
          <span className={styles.rate} role="group" aria-label="¿Te sirvió?">
            <button type="button" className={clsx(styles.tool, message.feedback === 1 && styles.up)} aria-pressed={message.feedback === 1} aria-label="Me sirvió" onClick={() => rate(1)}>
              <ThumbsUp size={15} aria-hidden />
            </button>
            <button type="button" className={clsx(styles.tool, message.feedback === -1 && styles.down)} aria-pressed={message.feedback === -1} aria-label="No me sirvió" onClick={() => rate(-1)}>
              <ThumbsDown size={15} aria-hidden />
            </button>
          </span>
        ) : null}
        {message.feedback ? <span className={styles.thanks} role="status">¡Gracias! Así Vito mejora.</span> : null}
        {sources ? <p className={styles.sources}>{sources}</p> : null}
      </div>
    </div>
  )
}
