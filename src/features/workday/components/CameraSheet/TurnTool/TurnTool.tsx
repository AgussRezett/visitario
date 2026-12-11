import { Smartphone } from 'lucide-react'
import clsx from 'clsx'
import type { Turn } from '../frame'
import controls from '../CameraControls/CameraControls.module.scss'
import styles from './TurnTool.module.scss'

interface TurnToolProps {
  /** iPhone can still be asked to read the tilt (from this tap). */
  canAsk: boolean
  /** Sideways said by hand (null: standing). */
  turn: Turn | null
  onAsk: () => void
  onTurn: (turn: Turn | null) => void
}

// Standing → turned right → turned left → standing.
const NEXT: Record<string, Turn | null> = { null: 90, 90: -90, '-90': null }

/**
 * When the camera can't tell the phone is sideways: first, on iPhone, asking for the tilt
 * (then it knows by itself); if not, a tap says "sideways" and which way, and the photo is
 * saved lying down. The phone drawn lies as the photo will.
 */
export function TurnTool({ canAsk, turn, onAsk, onTurn }: TurnToolProps) {
  if (canAsk) {
    return (
      <button type="button" className={clsx(controls.tool, styles.ask)} aria-label="Detectar foto horizontal" onClick={onAsk}>
        <Smartphone size={20} aria-hidden className={styles.wobble} />
      </button>
    )
  }
  const label = turn === null ? 'Foto horizontal' : turn === 90 ? 'Foto horizontal, girada a la derecha' : 'Foto horizontal, girada a la izquierda'
  return (
    <button type="button" className={clsx(controls.tool, turn !== null && controls.on)} aria-pressed={turn !== null} aria-label={label}
      onClick={() => onTurn(NEXT[String(turn)] ?? null)}>
      <Smartphone size={20} aria-hidden className={styles.phone} data-turn={turn ?? undefined} />
    </button>
  )
}
