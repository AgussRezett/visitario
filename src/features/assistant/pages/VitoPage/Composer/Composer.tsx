import { useState } from 'react'
import { ArrowUp } from 'lucide-react'
import styles from './Composer.module.scss'

const MAX = 2000

interface ComposerProps {
  busy: boolean
  onSend: (text: string) => void
}

/** Where the question is written: Enter sends, Shift + Enter breaks the line. */
export function Composer({ busy, onSend }: ComposerProps) {
  const [text, setText] = useState('')
  const send = () => {
    const question = text.trim()
    if (!question || busy) return
    onSend(question)
    setText('')
  }
  return (
    <form className={styles.composer} onSubmit={(e) => { e.preventDefault(); send() }}>
      <label className={styles.field}>
        <span className={styles.label}>Preguntale a Vito</span>
        <textarea
          className={styles.input}
          value={text}
          maxLength={MAX}
          rows={1}
          placeholder="Preguntale a Vito sobre tu equipo, tus locales o tus jornadas…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
      </label>
      <button type="submit" className={styles.send} disabled={busy || !text.trim()} aria-label="Enviar">
        <ArrowUp size={22} aria-hidden />
      </button>
    </form>
  )
}
