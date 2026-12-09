import { useRef } from 'react'

/**
 * Two fingers on the picture zoom it, as in the phone's camera. `up` says whether the finger
 * lifted was part of a pinch (then it is not a tap to focus).
 */
export function usePinch(zoom: number | null, onZoom: (z: number) => void) {
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const start = useRef<{ dist: number; zoom: number } | null>(null)
  const pinched = useRef(false)
  const frame = useRef(0)

  const spread = () => {
    const [a, b] = [...pointers.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  return {
    down(e: React.PointerEvent) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.current.size === 2 && zoom !== null) {
        start.current = { dist: spread(), zoom }
        pinched.current = true
      }
    },
    move(e: React.PointerEvent) {
      if (!pointers.current.has(e.pointerId)) return
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const from = start.current
      if (pointers.current.size !== 2 || !from || !from.dist) return
      const next = from.zoom * (spread() / from.dist)
      // One change per frame: the camera can't take more.
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => onZoom(next))
    },
    /** Whether that finger was pinching. */
    up(e: React.PointerEvent): boolean {
      pointers.current.delete(e.pointerId)
      if (pointers.current.size < 2) start.current = null
      const was = pinched.current
      if (pointers.current.size === 0) pinched.current = false
      return was
    },
  }
}
