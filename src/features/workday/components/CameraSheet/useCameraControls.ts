import { useCallback, useEffect, useMemo, useState } from 'react'
import { fit, readCaps, type CameraCaps } from './controls'

export type FocusState = 'auto' | 'locked' | 'manual'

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
    const next = fit(z, caps.zoom)
    setZoomState(next)
    void apply({ zoom: next })
  }, [caps.zoom, apply])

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

  return { caps, zoom, setZoom, focus, focusAt, focusAuto, distance, focusBy, exposure, setExposure, torch, toggleTorch }
}

export type CameraControls = ReturnType<typeof useCameraControls>
