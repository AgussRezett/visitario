import { useEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import styles from './Question.module.scss'

interface QuestionProps {
  text: string
  /** The last question can be changed: it is asked again and what came after it goes. */
  editable: boolean
  onSend: (text: string) => void
}

/** One of the person's questions, on the right; the last one, editable in place. */
export function Question({ text, editable, onSend }: QuestionProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(text)
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!editing) return
    const el = input.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
  }, [editing])

  if (editing) {
    const changed = draft.trim() && draft.trim() !== text
    const send = () => {
      if (!changed) return
      setEditing(false)
      onSend(draft.trim())
    }
    return (
      <form className={styles.edit} onSubmit={(e) => { e.preventDefault(); send() }}>
        <label className={styles.label} htmlFor="vito-edit">Editar la pregunta</label>
        <textarea id="vito-edit" ref={input} className={styles.input} value={draft} maxLength={2000} rows={2}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false)
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }} />
        <div className={styles.editActions}>
          <button type="button" className={styles.cancel} onClick={() => { setEditing(false); setDraft(text) }}>Cancelar</button>
          <button type="submit" className={styles.save} disabled={!changed}>Enviar</button>
        </div>
      </form>
    )
  }

  return (
    <div className={styles.question}>
      <p className={styles.bubble}>{text}</p>
      {editable ? (
        <button type="button" className={styles.editButton} aria-label="Editar la pregunta" onClick={() => { setDraft(text); setEditing(true) }}>
          <Pencil size={15} aria-hidden />Editar
        </button>
      ) : null}
    </div>
  )
}
