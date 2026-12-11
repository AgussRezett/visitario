import { useState } from 'react'
import { Flashlight, FlashlightOff, Lock, ScanEye, Sun } from 'lucide-react'
import clsx from 'clsx'
import { exposureLabel, zoomLabel, type Lens } from '../controls'
import type { CameraControls as Controls } from '../useCameraControls'
import styles from './CameraControls.module.scss'

interface CameraControlsProps {
  controls: Controls
  lenses: Lens[]
  /** Which lens is on (-1: none of them). */
  active: number
  onLens: (lens: Lens) => void
  /** One more tool at the end of the column (saying the photo is sideways). */
  extra?: React.ReactNode
}

type Panel = 'light' | 'focus' | null

/**
 * The camera's controls over the picture, only those the phone allows: the flashlight, the
 * light, focus by hand, the focus fixed by a tap, and the lenses (0.5x, 1x, 2x) under it.
 */
export function CameraControls({ controls: c, lenses, active, onLens, extra }: CameraControlsProps) {
  const [panel, setPanel] = useState<Panel>(null)
  const { caps } = c
  const toggle = (p: Exclude<Panel, null>) => setPanel((now) => (now === p ? null : p))
  const tools = caps.torch || caps.exposure || caps.manualFocus || extra

  return (
    <>
      {tools ? (
        <div className={styles.tools}>
          {caps.torch ? (
            <button type="button" className={clsx(styles.tool, c.torch && styles.on)} aria-pressed={c.torch} aria-label="Linterna" onClick={c.toggleTorch}>
              {c.torch ? <Flashlight size={20} aria-hidden /> : <FlashlightOff size={20} aria-hidden />}
            </button>
          ) : null}
          {caps.exposure ? (
            <button type="button" className={clsx(styles.tool, (panel === 'light' || c.exposure !== 0) && styles.on)} aria-pressed={panel === 'light'} aria-label="Luz" onClick={() => toggle('light')}>
              <Sun size={20} aria-hidden />
            </button>
          ) : null}
          {caps.manualFocus ? (
            <button type="button" className={clsx(styles.tool, (panel === 'focus' || c.focus === 'manual') && styles.on)} aria-pressed={panel === 'focus'} aria-label="Enfoque a mano" onClick={() => toggle('focus')}>
              <ScanEye size={20} aria-hidden />
            </button>
          ) : null}
          {extra}
        </div>
      ) : null}

      {c.focus === 'locked' ? (
        <div className={styles.lock} role="status">
          <Lock size={14} aria-hidden />Enfoque fijo
          <button type="button" className={styles.lockAuto} onClick={c.focusAuto}>Auto</button>
        </div>
      ) : null}

      <div className={styles.bottom}>
        {panel === 'light' && caps.exposure ? (
          <div className={styles.panel}>
            <label className={styles.slider}>
              <span className={styles.sliderName}>Luz <b>{exposureLabel(c.exposure)}</b></span>
              <input type="range" min={caps.exposure.min} max={caps.exposure.max} step={caps.exposure.step} value={c.exposure}
                onChange={(e) => c.setExposure(Number(e.target.value))} aria-valuetext={exposureLabel(c.exposure)} />
            </label>
            <button type="button" className={styles.reset} disabled={c.exposure === 0} onClick={() => c.setExposure(0)}>Auto</button>
          </div>
        ) : null}
        {panel === 'focus' && caps.manualFocus ? (
          <div className={styles.panel}>
            <label className={styles.slider}>
              <span className={styles.sliderName}>Enfoque <b>{c.focus === 'manual' ? 'a mano' : 'automático'}</b></span>
              <input type="range" min={caps.manualFocus.min} max={caps.manualFocus.max} step={caps.manualFocus.step}
                value={c.distance ?? caps.manualFocus.min} onChange={(e) => c.focusBy(Number(e.target.value))}
                aria-valuetext={c.focus === 'manual' ? 'a mano' : 'automático'} />
              <span className={styles.ends} aria-hidden><span>Cerca</span><span>Lejos</span></span>
            </label>
            <button type="button" className={styles.reset} disabled={c.focus === 'auto'} onClick={c.focusAuto}>Auto</button>
          </div>
        ) : null}
        {lenses.length ? (
          <div className={styles.lenses} role="group" aria-label="Lentes">
            {lenses.map((l, i) => {
              const on = i === active
              // The lens on shows the zoom as it is now (a pinch leaves it in between).
              const label = on && l.zoom !== null && c.zoom !== null ? zoomLabel(c.zoom) : l.label
              return (
                <button key={`${l.deviceId}-${l.label}`} type="button" className={clsx(styles.lens, on && styles.lensOn)} aria-pressed={on}
                  aria-label={l.label.startsWith('Lente') ? l.label : `Lente ${l.label}`} onClick={() => onLens(l)}>
                  {label}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
    </>
  )
}
