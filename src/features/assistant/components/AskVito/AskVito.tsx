import { Link } from '@tanstack/react-router'
import { useWorkContext } from '@/features/workday/context'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import styles from './AskVito.module.scss'

/** Vito on a screen about something: opens the chat with a question about it, ready to send. */
export function AskVito({ question, label = 'Preguntale a Vito' }: { question: string; label?: string }) {
  const ctx = useWorkContext()
  if (ctx?.role !== 'supervisor' && ctx?.role !== 'admin') return null
  return (
    <Link to="/s/vito" search={{ q: question }} className={styles.ask}>
      <VitoMark size="sm" />
      {label}
    </Link>
  )
}
