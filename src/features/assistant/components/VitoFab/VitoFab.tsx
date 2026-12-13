import { Link, useMatches, useRouterState } from '@tanstack/react-router'
import type { Role } from '@/domain/roles'
import { VitoMark } from '@/features/assistant/components/VitoMark'
import { panelFits, useVitoPanel } from '@/features/assistant/vito-panel'
import styles from './VitoFab.module.scss'

/**
 * Vito one tap away for supervisors and admins, on every screen but the chat and full-screen
 * ones. On a computer it opens Vito beside the screen; on a phone, its page. It blinks while it
 * waits; on hover it looks up and says what it is for.
 */
export function VitoFab({ role }: { role: Role | null }) {
  const panel = useVitoPanel()
  const path = useRouterState({ select: (r) => r.location.pathname })
  const immersive = useMatches({ select: (matches) => matches.some((m) => m.staticData.immersive) })
  if ((role !== 'supervisor' && role !== 'admin') || immersive || path.startsWith('/s/vito') || panel?.open) return null
  return (
    <Link to="/s/vito" className={styles.fab} aria-label="Preguntale a Vito" onClick={(e) => {
      if (panel?.available && panelFits()) {
        e.preventDefault()
        panel.show()
      }
    }}>
      <VitoMark size="md" />
      <span className={styles.label} aria-hidden>Preguntale a Vito</span>
    </Link>
  )
}
