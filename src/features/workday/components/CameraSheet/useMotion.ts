import { useEffect, useState } from 'react'
import { turnFor, type Turn } from './frame'

export const isIOS = () =>
  typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

type MotionPermission = { requestPermission?: () => Promise<string> }

const motionPermission = () => (globalThis as { DeviceMotionEvent?: MotionPermission }).DeviceMotionEvent?.requestPermission

/** Whether the phone asks before reading its tilt (iPhone). */
export const motionNeedsAsking = () => typeof motionPermission() === 'function'

/** iPhone asks once to read the phone's tilt; it only asks from inside a tap. True: allowed. */
export async function askMotion(): Promise<boolean> {
  const ask = motionPermission()
  if (typeof ask !== 'function') return true
  return ask.call((globalThis as { DeviceMotionEvent?: unknown }).DeviceMotionEvent).then((r) => r === 'granted', () => false)
}

/** Without a reading this long after opening, the tilt is not coming (no permission or sensor). */
const SILENT_MS = 1500

/**
 * How to turn the picture for the way the phone is held right now (see turnFor), and whether
 * the tilt is being read at all: `silent` once nothing came for a moment.
 */
export function useTurn(): { turn: Turn; silent: boolean } {
  const [turn, setTurn] = useState<Turn>(0)
  const [heard, setHeard] = useState(false)
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const ios = isIOS()
    const on = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity
      if (g?.x == null || g.y == null) return
      setHeard(true)
      const angle = typeof screen !== 'undefined' ? screen.orientation?.angle ?? 0 : 0
      setTurn(turnFor({ x: g.x, y: g.y }, ios, angle))
    }
    window.addEventListener('devicemotion', on)
    const timer = window.setTimeout(() => setWaited(true), SILENT_MS)
    return () => {
      window.removeEventListener('devicemotion', on)
      window.clearTimeout(timer)
    }
  }, [])
  return { turn, silent: waited && !heard }
}
