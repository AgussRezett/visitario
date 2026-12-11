import { useEffect, useState } from 'react'
import { RotateCcw, RotateCw, Save } from 'lucide-react'
import { addQuarter } from '@/domain/crop'
import { Banner } from '@/ui/Banner'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { rotatedFile } from '@/features/workday/api/rotate-file'
import styles from './RotateSheet.module.scss'

interface RotateSheetProps {
  open: boolean
  url: string | undefined
  /** The photo's size, to show it turned in its own shape. */
  width: number
  height: number
  title: string
  /** The photo's bytes (the link shows it but can't be read). */
  load: () => Promise<Blob | null>
  onClose: () => void
  /** The turned file and the quarter turns clockwise (1, 2 or 3). */
  onSave: (file: File, quarters: number) => unknown
}

/**
 * Turning a photo taken sideways: left or right as many times as needed, seen as it will be,
 * then saved once (the turned photo replaces it).
 */
export function RotateSheet({ open, url, width, height, title, load, onClose, onSave }: RotateSheetProps) {
  const [quarters, setQuarters] = useState(0)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  // The picture's own size, once loaded (a photo just taken may not have it saved yet).
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)

  useEffect(() => {
    if (open) {
      setQuarters(0)
      setFailed(false)
    }
  }, [open])

  const sideways = quarters % 2 === 1
  const ratio = natural ? natural.w / natural.h : width && height ? width / height : 3 / 4
  const shown = sideways ? 1 / ratio : ratio

  const save = async () => {
    if (!quarters) return
    setSaving(true)
    setFailed(false)
    try {
      const blob = await load()
      if (!blob) throw new Error('No photo')
      await onSave(await rotatedFile(blob, quarters), quarters)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Girar foto" subtitle={title}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Cancelar</Button>
        <Button size="md" disabled={!quarters} loading={saving} onClick={save}><Save size={18} aria-hidden />Guardar</Button>
      </>}>
      <div className={styles.body}>
        <div className={styles.frame} style={{ aspectRatio: String(shown), width: `min(100%, calc(48dvh * ${shown}))` }}>
          {url ? (
            <img src={url} alt="" draggable={false} className={styles.image}
              onLoad={(e) => e.currentTarget.naturalWidth && setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              style={{
                // Turned a quarter, its width fills the frame's height and its height the width.
                width: sideways ? `${100 / shown}%` : '100%',
                height: sideways ? `${100 * shown}%` : '100%',
                transform: `translate(-50%, -50%) rotate(${quarters * 90}deg)`,
              }} />
          ) : null}
        </div>
        <div className={styles.turns}>
          <Button variant="secondary" size="md" onClick={() => setQuarters((q) => addQuarter(q, -1))}><RotateCcw size={18} aria-hidden />Izquierda</Button>
          <Button variant="secondary" size="md" onClick={() => setQuarters((q) => addQuarter(q, 1))}><RotateCw size={18} aria-hidden />Derecha</Button>
        </div>
        <p className={styles.hint} role="status">
          {quarters ? `Girada ${quarters === 2 ? 'boca abajo' : quarters === 1 ? 'a la derecha' : 'a la izquierda'}. Al guardar, la foto girada reemplaza a la de antes.` : 'Girala hasta que se vea derecha.'}
        </p>
        {failed ? <Banner tone="error">No pudimos girar la foto. Probá de nuevo.</Banner> : null}
      </div>
    </Sheet>
  )
}
