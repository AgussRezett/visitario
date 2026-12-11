import { Plus, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { formatDayMonth } from '@/domain/dates'
import { Button } from '@/ui/Button'
import type { Conversation } from '@/features/assistant/api'
import styles from './ConversationList.module.scss'

interface ConversationListProps {
  conversations: Conversation[]
  current: string | null
  onOpen: (id: string | null) => void
  onRemove: (id: string) => void
}

/** The person's conversations with Vito, and a new one. */
export function ConversationList({ conversations, current, onOpen, onRemove }: ConversationListProps) {
  return (
    <nav className={styles.list} aria-label="Conversaciones con Vito">
      {current ? (
        <Button variant="secondary" size="md" className={styles.new} onClick={() => onOpen(null)}>
          <Plus size={18} aria-hidden />Nueva conversación
        </Button>
      ) : null}
      {conversations.length ? (
        <ul className={styles.items}>
          {conversations.map((c) => (
            <li key={c.id} className={clsx(styles.item, c.id === current && styles.on)}>
              <button type="button" className={styles.open} aria-current={c.id === current ? 'true' : undefined} onClick={() => onOpen(c.id)}>
                <span className={styles.title}>{c.title}</span>
                <span className={styles.when}>{formatDayMonth(c.updatedAt.slice(0, 10))}</span>
              </button>
              <button type="button" className={styles.remove} aria-label={`Borrar "${c.title}"`} onClick={() => onRemove(c.id)}>
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>Tus conversaciones con Vito van a aparecer acá.</p>
      )}
    </nav>
  )
}
