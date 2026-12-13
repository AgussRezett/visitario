import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { lookedAt } from '@/domain/vito-ui'
import type { ChatMessage } from '@/features/assistant/api'
import { VitoText } from '@/features/assistant/components/VitoText'
import styles from './Answer.module.scss'

/** One of Vito's answers: the text on the page, and under it what it looked at and a copy button. */
export function Answer({ message }: { message: ChatMessage }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(t)
  }, [copied])
  const sources = lookedAt(message.tools)
  const copy = () => {
    void navigator.clipboard?.writeText(message.content).then(() => setCopied(true), () => undefined)
  }
  return (
    <div className={styles.answer}>
      <VitoText text={message.content} />
      <div className={styles.meta}>
        <button type="button" className={styles.copy} onClick={copy} aria-label={copied ? 'Copiado' : 'Copiar la respuesta'}>
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
        {sources ? <p className={styles.sources}>{sources}</p> : null}
      </div>
    </div>
  )
}
