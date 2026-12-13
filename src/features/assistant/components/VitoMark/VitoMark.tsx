import clsx from 'clsx'
import styles from './VitoMark.module.scss'

export type VitoMood = 'idle' | 'thinking'

interface VitoMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** idle: blinks now and then. thinking: looks from side to side. */
  mood?: VitoMood
  className?: string
}

/**
 * Vito: a lime speech bubble with two eyes. A chat that looks back at you, in Visitario's
 * colors; it blinks while it waits and looks around while it works. A parent can make it look
 * somewhere with --vito-look-x / --vito-look-y (the floating button looks up at you on hover).
 */
export function VitoMark({ size = 'md', mood = 'idle', className }: VitoMarkProps) {
  const working = mood === 'thinking'
  return (
    <svg className={clsx(styles.mark, styles[size], working && styles.thinking, className)} viewBox="0 0 32 32" aria-hidden>
      <path className={styles.bubble} d="M11 2h10a9 9 0 0 1 9 9v6a9 9 0 0 1-9 9h-8.5l-5.2 4.1a.8.8 0 0 1-1.3-.7l.6-4.3A9 9 0 0 1 2 17v-6a9 9 0 0 1 9-9Z" />
      <g className={styles.eyes}>
        <rect className={styles.eye} x="10.5" y="10" width="3.4" height="7" rx="1.7" />
        <rect className={styles.eye} x="18.1" y="10" width="3.4" height="7" rx="1.7" />
      </g>
    </svg>
  )
}
