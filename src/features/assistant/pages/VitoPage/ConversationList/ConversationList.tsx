import { Plus, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { todayInArgentina } from '@/domain/dates'
import { groupByWhen } from '@/domain/vito-ui'
import { Button } from '@/ui/Button'
import type { Conversation } from '@/features/assistant/api'
import styles from './ConversationList.module.scss'

interface ConversationListProps {
  conversations: Conversation[]
  current: string | null
  onOpen: (id: string | null) => void
  onRemove: (id: string) => void
}

// The day of the last message, in Argentina.
const arDay = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 10)

/** The person's conversations with Vito, grouped by when they last talked, and a new one. */
export function ConversationList({ conversations, current, onOpen, onRemove }: ConversationListProps) {
  const groups = groupByWhen(conversations.map((c) => ({ ...c, day: arDay(c.updatedAt) })), todayInArgentina())
  return (
    <nav className={styles.list} aria-label="Conversaciones con Vito">
      {current ? (
        <Button variant="secondary" size="md" className={styles.new} onClick={() => onOpen(null)}>
          <Plus size={18} aria-hidden />Nueva conversación
        </Button>
      ) : null}
      {groups.map((g) => (
        <section key={g.when} className={styles.group} aria-label={g.when}>
          <h2 className={styles.when}>{g.when}</h2>
          <ul className={styles.items}>
            {g.items.map((c) => (
              <li key={c.id} className={clsx(styles.item, c.id === current && styles.on)}>
                <button type="button" className={styles.open} aria-current={c.id === current ? 'true' : undefined} onClick={() => onOpen(c.id)}>
                  {c.title}
                </button>
                <button type="button" className={styles.remove} aria-label={`Borrar "${c.title}"`} onClick={() => onRemove(c.id)}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}
