import clsx from 'clsx'
import styles from './VitoMark.module.scss'

/** Vito's face: a lime square with a V, like Visitario's tick. */
export function VitoMark({ size = 'md', thinking = false }: { size?: 'sm' | 'md' | 'lg'; thinking?: boolean }) {
  return <span className={clsx(styles.mark, styles[size], thinking && styles.thinking)} aria-hidden>V</span>
}
