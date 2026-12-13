import { Link } from '@tanstack/react-router'
import { useWorkContext } from '@/features/workday/context'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { panelFits, useVitoPanel } from '@/features/assistant/vito-panel'
import styles from './AskVito.module.scss'

/**
 * Vito on a screen about something: the question about it, written and ready to send. On a
 * computer it opens beside the screen (which Vito then knows); on a phone, in its page.
 */
export function AskVito({ question, label = 'Preguntale a Vito' }: { question: string; label?: string }) {
  const ctx = useWorkContext()
  const panel = useVitoPanel()
  if (ctx?.role !== 'supervisor' && ctx?.role !== 'admin') return null
  return (
    <Link to="/s/vito" search={{ q: question }} className={styles.ask} onClick={(e) => {
      if (panel?.available && panelFits()) {
        e.preventDefault()
        panel.show(question)
      }
    }}>
      <VitoMark size="xs" />
      {label}
    </Link>
  )
}
