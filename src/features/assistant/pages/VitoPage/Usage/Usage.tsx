import clsx from 'clsx'
import type { VitoQuotaView } from '@/domain/vito-quota'
import styles from './Usage.module.scss'

/** Under the question: what is left of my questions (or why it is closed), and a reminder. */
export function Usage({ quota }: { quota: VitoQuotaView | null }) {
  return (
    <div className={styles.usage}>
      {quota ? (
        <p className={clsx(styles.left, quota.low && styles.low)} role={quota.left ? undefined : 'status'}>
          {quota.used !== null ? (
            <span className={styles.meter} role="progressbar" aria-label="Preguntas usadas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={quota.used}>
              <span style={{ width: `${quota.used}%` }} />
            </span>
          ) : null}
          {quota.text}
        </p>
      ) : null}
      <p className={styles.note}>Vito puede equivocarse: revisá los datos importantes.</p>
    </div>
  )
}
