import { Link, useMatches, useRouterState } from '@tanstack/react-router'
import type { Role } from '@/domain/roles'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import styles from './VitoFab.module.scss'

/** Vito one tap away for supervisors and admins, on every screen but the chat and full-screen ones. */
export function VitoFab({ role }: { role: Role | null }) {
  const path = useRouterState({ select: (r) => r.location.pathname })
  const immersive = useMatches({ select: (matches) => matches.some((m) => m.staticData.immersive) })
  if ((role !== 'supervisor' && role !== 'admin') || immersive || path.startsWith('/s/vito')) return null
  return (
    <Link to="/s/vito" className={styles.fab} aria-label="Preguntale a Vito" title="Preguntale a Vito">
      <VitoMark />
    </Link>
  )
}
