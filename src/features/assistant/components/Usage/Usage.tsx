import { useEffect, useId, useRef, useState } from 'react'
import clsx from 'clsx'
import { renewsOn } from '@/domain/ai-quota'
import { todayInArgentina } from '@/domain/dates'
import { CLOSED_TEXT, type UsageShare, type VitoUsageView } from '@/domain/vito-quota'
import styles from './Usage.module.scss'

const level = (pct: number) => (pct >= 90 ? 'high' : pct >= 70 ? 'mid' : undefined)

/** A small ring that fills as the use grows, with the percent in the middle. */
function Ring({ percent }: { percent: number }) {
  const r = 9
  const length = 2 * Math.PI * r
  return (
    <svg className={styles.ring} viewBox="0 0 24 24" aria-hidden data-level={level(percent)}>
      <circle className={styles.track} cx="12" cy="12" r={r} />
      <circle className={styles.fill} cx="12" cy="12" r={r} strokeDasharray={length} strokeDashoffset={length * (1 - percent / 100)} />
    </svg>
  )
}

function Part({ title, part, renews }: { title: string; part: UsageShare; renews: string }) {
  return (
    <div className={styles.part}>
      <div className={styles.partHead}>
        <span className={styles.partTitle}>{title}</span>
        <span className={styles.partValue}>{part.used} % usado</span>
      </div>
      <div className={styles.bar} data-level={level(part.used)}><span style={{ width: `${part.used}%` }} /></div>
      <p className={styles.partNote}>{part.left ? `Te queda ${part.left} %. ` : ''}{renews}</p>
    </div>
  )
}

/**
 * Under the question: how much of Vito is used, as a small ring with its percent (the closer
 * limit, the person's day or the company's month). A tap opens the detail above it.
 */
export function Usage({ usage }: { usage: VitoUsageView | null }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div className={styles.usage}>
      {usage ? (
        <div ref={box} className={styles.anchor}>
          <button type="button" className={clsx(styles.toggle, usage.closed && styles.closed)} aria-expanded={open} aria-controls={id}
            aria-label={`Uso de Vito: ${usage.percent} % usado. Ver el detalle`} onClick={() => setOpen((o) => !o)}>
            <Ring percent={usage.percent} />
            <span className={styles.percent}>{usage.percent} %</span>
          </button>
          {open ? (
            <div id={id} className={styles.panel} role="dialog" aria-label="Uso de Vito">
              <p className={styles.panelTitle}>Uso de Vito</p>
              {usage.closed ? <p className={styles.closedText}>{CLOSED_TEXT[usage.closed]}</p> : null}
              {usage.closed !== 'plan' ? (
                <>
                  {usage.day ? <Part title="Tu día" part={usage.day} renews="Se renueva mañana a las 00:00." /> : null}
                  <Part title="Tu empresa este mes" part={usage.month} renews={`Se renueva el ${renewsOn(todayInArgentina())}.`} />
                  <p className={styles.panelNote}>Cada mensaje que le mandás a Vito suma. {usage.day ? 'El límite de tu día lo fija el admin de tu empresa.' : 'Tu empresa no limita el uso por día.'}</p>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <p className={styles.note}>Vito puede equivocarse: revisá lo importante.</p>
    </div>
  )
}
