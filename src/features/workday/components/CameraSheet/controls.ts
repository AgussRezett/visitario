// What the phone's camera lets the page control, and its lenses (0.5x, 1x, 2x).
// Android (Chrome) usually gives focus, light, zoom and the flashlight; iPhone gives zoom,
// the flashlight and each lens as its own camera. Only what there is gets a control.

export interface Range {
  min: number
  max: number
  step: number
}

export interface CameraCaps {
  zoom: Range | null
  /** Tap to focus there (and it stays there: no more hunting). */
  tapFocus: boolean
  /** Back to focusing by itself. */
  autoFocus: boolean
  /** Focus by hand, near to far. */
  manualFocus: Range | null
  /** Lighter or darker. */
  exposure: Range | null
  torch: boolean
}

type Raw = Record<string, unknown>

function range(v: unknown): Range | null {
  if (!v || typeof v !== 'object') return null
  const { min, max, step } = v as { min?: unknown; max?: unknown; step?: unknown }
  if (typeof min !== 'number' || typeof max !== 'number' || !(max > min)) return null
  return { min, max, step: typeof step === 'number' && step > 0 ? step : (max - min) / 100 }
}

const modes = (v: unknown): string[] => (Array.isArray(v) ? v.filter((m): m is string => typeof m === 'string') : [])

/** The track's capabilities (`getCapabilities()`), as the controls to show. */
export function readCaps(raw: Raw): CameraCaps {
  const focus = modes(raw.focusMode)
  return {
    zoom: range(raw.zoom),
    tapFocus: 'pointsOfInterest' in raw || focus.includes('single-shot'),
    autoFocus: focus.includes('continuous'),
    manualFocus: focus.includes('manual') ? range(raw.focusDistance) : null,
    exposure: range(raw.exposureCompensation),
    torch: raw.torch === true || (Array.isArray(raw.torch) && raw.torch.includes(true)),
  }
}

/** A value the control can take: inside the range and on its steps. */
export function fit(value: number, r: Range): number {
  const clamped = Math.min(r.max, Math.max(r.min, value))
  const steps = Math.round((clamped - r.min) / r.step)
  return Number(Math.min(r.max, r.min + steps * r.step).toFixed(4))
}

/** "0.5x", "1x", "1.4x": as phone cameras say it. */
export function zoomLabel(z: number): string {
  const rounded = Math.round(z * 10) / 10
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}x`
}

/** "+0.7", "0", "-1.3": the light, as a camera says it. */
export function exposureLabel(e: number): string {
  const rounded = Math.round(e * 10) / 10
  if (rounded === 0) return '0'
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)}`
}

export interface Lens {
  label: string
  /** The camera to open. */
  deviceId: string
  /** The zoom to set on it; null when it has none (its own lens). */
  zoom: number | null
}

const FRONT = /front|frontal|delantera|user/i
const ULTRA = /ultra/i
const TELE = /tele/i

/**
 * The lenses to offer, from the main rear camera (`main`, its zoom) and the rear cameras the
 * phone lists. A zoom that goes below 1 is the wide lens itself (Android); otherwise a camera
 * called "ultra" (iPhone). 2x by zoom, or a camera called "tele". Rear cameras without a
 * telling name (Android) are offered as they come. Only one: nothing to choose.
 */
export function lensesFor(main: { deviceId: string; zoom: Range | null }, cameras: { deviceId: string; label: string }[]): Lens[] {
  const rear = cameras.filter((c) => c.deviceId !== main.deviceId && !FRONT.test(c.label))
  const ultra = rear.find((c) => ULTRA.test(c.label))
  const tele = rear.find((c) => TELE.test(c.label))
  const z = main.zoom
  const lenses: Lens[] = []
  if (z && z.min < 0.95) lenses.push({ label: zoomLabel(z.min), deviceId: main.deviceId, zoom: z.min })
  else if (ultra) lenses.push({ label: '0.5x', deviceId: ultra.deviceId, zoom: null })
  lenses.push({ label: '1x', deviceId: main.deviceId, zoom: z ? fit(1, z) : null })
  if (z && z.max >= 2) lenses.push({ label: '2x', deviceId: main.deviceId, zoom: 2 })
  else if (tele) lenses.push({ label: 'Tele', deviceId: tele.deviceId, zoom: null })
  if (lenses.length === 1 && !ultra && !tele) {
    rear.forEach((c, i) => lenses.push({ label: `Lente ${i + 2}`, deviceId: c.deviceId, zoom: null }))
  }
  return lenses.length > 1 ? lenses : []
}

/** Which lens is on: the open camera and, on it, the preset nearest the zoom (at or below). */
export function activeLens(lenses: Lens[], deviceId: string, zoom: number | null): number {
  let best = -1
  lenses.forEach((l, i) => {
    if (l.deviceId !== deviceId) return
    if (l.zoom === null || zoom === null) {
      if (best < 0) best = i
      return
    }
    if (l.zoom <= zoom + 0.01) best = i
  })
  return best
}
