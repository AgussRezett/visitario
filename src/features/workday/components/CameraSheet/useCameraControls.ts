import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fit, readCaps, type CameraCaps } from './controls'

export type FocusState = 'auto' | 'locked' | 'manual'

/** How long a lens change glides, as in the phone's camera. */
const GLIDE_MS = 320
const easeOut = (t: number) => 1 - (1 - t) ** 3

const NONE: CameraCaps = { zoom: null, tapFocus: false, autoFocus: false, manualFocus: null, exposure: null, torch: false }

/**
 * The camera's controls on its track: zoom, focus (tap to fix it there, by hand, or by
 * itself), light and the flashlight. A phone that refuses one just keeps going as it was.
 * `startZoom` is the lens chosen before this camera opened (0.5x, 2x).
 */
export function useCameraControls(track: MediaStreamTrack | null, startZoom: number | null) {
  const caps = useMemo<CameraCaps>(() => (track?.getCapabilities ? readCaps(track.getCapabilities() as Record<string, unknown>) : NONE), [track])
  const [zoom, setZoomState] = useState<number | null>(null)
  const [focus, setFocus] = useState<FocusState>('auto')
  const [distance, setDistance] = useState<number | null>(null)
  const [exposure, setExposureState] = useState(0)
  const [torch, setTorch] = useState(false)
  // The glide under way: a new one (or a pinch) stops it.
  const glide = useRef(0)

  const apply = useCallback((set: Record<string, unknown>) => {
    if (!track) return Promise.resolve(false)
    return track.applyConstraints({ advanced: [set as MediaTrackConstraintSet] }).then(() => true, () => false)
  }, [track])

  // A camera just opened: focusing by itself, its zoom (or the lens chosen), light at 0.
  useEffect(() => {
    if (!track) return
    const settings = (track.getSettings?.() ?? {}) as Record<string, unknown>
    setFocus('auto')
    setTorch(false)
    setExposureState(typeof settings.exposureCompensation === 'number' ? settings.exposureCompensation : 0)
    setDistance(typeof settings.focusDistance === 'number' ? settings.focusDistance : null)
    if (caps.autoFocus) void apply({ focusMode: 'continuous' })
    const z = caps.zoom
    if (!z) return setZoomState(null)
    const want = startZoom !== null ? fit(startZoom, z) : typeof settings.zoom === 'number' ? settings.zoom : fit(1, z)
    setZoomState(want)
    if (want !== settings.zoom) void apply({ zoom: want })
  }, [track, caps, apply, startZoom])

  const setZoom = useCallback((z: number) => {
    if (!caps.zoom) return
    glide.current += 1
    const next = fit(z, caps.zoom)
    setZoomState(next)
    void apply({ zoom: next })
  }, [caps.zoom, apply])

  /**
   * To a lens's zoom, gliding: a step each frame the camera is free (a step still being set
   * skips the frame), then exactly there. Reduced motion jumps.
   */
  const zoomTo = useCallback((z: number) => {
    const r = caps.zoom
    if (!r) return
    const to = fit(z, r)
    const from = zoom ?? to
    if (from === to || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setZoom(to)
    const id = ++glide.current
    const start = performance.now()
    let busy = false
    const step = (now: number) => {
      if (glide.current !== id) return
      const t = Math.min(1, (now - start) / GLIDE_MS)
      const value = t === 1 ? to : from + (to - from) * easeOut(t)
      setZoomState(t === 1 ? to : value)
      if (t === 1) {
        void apply({ zoom: to })
        return
      }
      if (!busy) {
        busy = true
        void apply({ zoom: Math.min(r.max, Math.max(r.min, value)) }).then(() => { busy = false })
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [caps.zoom, zoom, apply, setZoom])

  /** Focus (and measure the light) there, and keep it: it no longer hunts. `point` in 0..1. */
  const focusAt = useCallback((point: { x: number; y: number }) => {
    if (!caps.tapFocus) return
    setFocus('locked')
    void apply({ pointsOfInterest: [point], focusMode: 'single-shot' })
  }, [caps.tapFocus, apply])

  const focusAuto = useCallback(() => {
    setFocus('auto')
    void apply({ focusMode: 'continuous' })
  }, [apply])

  const focusBy = useCallback((d: number) => {
    if (!caps.manualFocus) return
    const next = fit(d, caps.manualFocus)
    setFocus('manual')
    setDistance(next)
    void apply({ focusMode: 'manual', focusDistance: next })
  }, [caps.manualFocus, apply])

  const setExposure = useCallback((e: number) => {
    if (!caps.exposure) return
    const next = fit(e, caps.exposure)
    setExposureState(next)
    void apply({ exposureCompensation: next })
  }, [caps.exposure, apply])

  const toggleTorch = useCallback(() => {
    const next = !torch
    void apply({ torch: next }).then((ok) => ok && setTorch(next))
  }, [torch, apply])

  return { caps, zoom, setZoom, zoomTo, focus, focusAt, focusAuto, distance, focusBy, exposure, setExposure, torch, toggleTorch }
}

export type CameraControls = ReturnType<typeof useCameraControls>
