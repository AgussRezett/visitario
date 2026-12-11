import { useEffect, useRef, useState } from 'react'
import { Camera, Focus, RefreshCw, Smartphone, X } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Logo } from '@/ui/Logo'
import { PHOTO_MAX_SIDE, PHOTO_QUALITY } from '@/domain/image'
import { markReady } from '@/features/workday/api/photos'
import { encodeJpeg } from './encode'
import { focusPoint, shotSize, type Turn } from './frame'
import { activeLens, lensesFor, readCaps, type Lens } from './controls'
import { CameraControls } from './CameraControls'
import { useCameraControls } from './useCameraControls'
import { askMotion, motionNeedsAsking, useTurn } from './useMotion'
import { TurnTool } from './TurnTool'
import { usePinch } from './usePinch'
import styles from './CameraSheet.module.scss'

interface CameraSheetProps {
  /** Rear camera for stores, front camera for a selfie. */
  facing: 'environment' | 'user'
  /** What the photo is of ("Fachada", "Antes"), named at the top. */
  subject?: string
  /** The frame is taken: the camera closes at once, the picture follows (a few ms later). */
  onShot: (photo: Promise<File>) => void
  onClose: () => void
  /** The browser cannot use the camera here: open the phone's camera app instead. */
  onFallback: () => void
}

type State = 'starting' | 'live' | 'blocked'

/**
 * One canvas for every shot, kept: a new one per photo piled up until the browser collected
 * them, and iPhone has a small budget for canvas memory (photo after photo got slower).
 */
let spare: HTMLCanvasElement | null = null
let encoding = false

/**
 * The frame straight at the kept size (1400 px, JPEG 72 %): drawn once, mirrored for a
 * selfie and turned when the phone is held sideways, and encoded once. Before, the full
 * camera frame was encoded at 92 %, then decoded, shrunk and encoded again.
 */
function snapshot(v: HTMLVideoElement, mirror: boolean, turn: Turn) {
  const size = shotSize(v.videoWidth, v.videoHeight, turn, PHOTO_MAX_SIDE)
  // A shot still encoding keeps its canvas; this one gets its own (rare: two shots at once).
  const canvas = !encoding && spare ? spare : document.createElement('canvas')
  if (!encoding) spare = canvas
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (turn === 90) {
    ctx.translate(size.width, 0)
    ctx.rotate(Math.PI / 2)
  } else if (turn === -90) {
    ctx.translate(0, size.height)
    ctx.rotate(-Math.PI / 2)
  }
  if (mirror) {
    ctx.translate(size.draw.width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(v, 0, 0, size.draw.width, size.draw.height)
  const own = canvas !== spare
  if (!own) encoding = true
  // The frame is in the canvas already: the camera can close while this finishes.
  return encodeJpeg(canvas, PHOTO_QUALITY).then((blob) => {
    if (own) {
      canvas.width = 0
      canvas.height = 0
    } else encoding = false
    if (!blob) throw new Error('encode')
    const file = new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' })
    markReady(file, size.width, size.height)
    return file
  })
}

/**
 * The camera inside Visitario. Opening the phone's camera app can make Android close the
 * browser to free memory, and the photo is lost on the way back; here the app stays open.
 * The picture is drawn on a canvas, so it carries no location.
 */
export function CameraSheet({ facing: initial, subject, onShot, onClose, onFallback }: CameraSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [facing, setFacing] = useState(initial)
  // A lens chosen that is its own camera (iPhone's 0.5x); null: the one for `facing`.
  const [device, setDevice] = useState<{ id: string; zoom: number | null } | null>(null)
  const [state, setState] = useState<State>('starting')
  const [canSwitch, setCanSwitch] = useState(false)
  const [shooting, setShooting] = useState(false)
  const [track, setTrack] = useState<MediaStreamTrack | null>(null)
  const [lenses, setLenses] = useState<Lens[]>([])
  const [ring, setRing] = useState<{ x: number; y: number; at: number } | null>(null)
  const motion = useTurn()
  // The tilt can't be read (iPhone without permission, no sensor): sideways is said by hand.
  const [manual, setManual] = useState<Turn | null>(null)
  const [asked, setAsked] = useState(false)
  const turn = manual ?? motion.turn
  const controls = useCameraControls(track, device?.zoom ?? null)
  const canFocus = controls.caps.tapFocus
  const pinch = usePinch(controls.zoom, controls.setZoom)

  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal?.()
  }, [])

  useEffect(() => {
    let alive = true
    const el = video.current
    setState('starting')
    setTrack(null)
    const which = device ? { deviceId: { exact: device.id } } : { facingMode: { ideal: facing } }
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { ...which, width: { ideal: 1600 }, height: { ideal: 1200 } } })
      .then(async (s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        const live = s.getVideoTracks()[0] ?? null
        if (video.current) {
          video.current.srcObject = s
          await video.current.play().catch(() => null)
        }
        setTrack(live)
        setState('live')
        const cameras = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'videoinput')
        if (!alive) return
        setCanSwitch(cameras.length > 1)
        // The lenses come from the main rear camera; another lens keeps the list it had.
        const main = live?.getSettings?.().deviceId
        if (!device && live && main) {
          setLenses(facing === 'environment' ? lensesFor({ deviceId: main, zoom: readCaps(live.getCapabilities?.() as Record<string, unknown> ?? {}).zoom }, cameras) : [])
        }
      })
      .catch(() => alive && setState('blocked'))
    return () => {
      alive = false
      stream.current?.getTracks().forEach((t) => t.stop())
      stream.current = null
      if (el) el.srcObject = null
    }
  }, [facing, device])

  const openDevice = track?.getSettings?.().deviceId ?? ''
  const lensOn = activeLens(lenses, openDevice, controls.zoom)
  const chooseLens = (l: Lens) => {
    if (l.deviceId === openDevice) {
      if (l.zoom !== null) controls.zoomTo(l.zoom)
      return
    }
    // Another camera (a lens of its own, or back to the main one): open it, at that lens's zoom.
    setDevice({ id: l.deviceId, zoom: l.zoom })
  }

  const shoot = () => {
    const v = video.current
    if (!v || !v.videoWidth || shooting) return
    setShooting(true)
    // Only a standing picture is turned: if the stream already lies down, it is right as it is.
    const photo = snapshot(v, facing === 'user', v.videoHeight > v.videoWidth ? turn : 0)
    if (!photo) return setShooting(false)
    // The camera stops now: its stream is the heaviest thing on screen.
    stream.current?.getTracks().forEach((t) => t.stop())
    onShot(photo)
  }

  /** Tap to focus there and keep it (where the phone allows it); a pinch zooms instead. */
  const focusAt = (e: React.PointerEvent<HTMLVideoElement>) => {
    if (pinch.up(e)) return
    const v = video.current
    if (!v || !canFocus || !v.videoWidth) return
    const box = v.getBoundingClientRect()
    const tap = { x: e.clientX - box.left, y: e.clientY - box.top }
    setRing({ ...tap, at: Date.now() })
    controls.focusAt(focusPoint(tap, box, { width: v.videoWidth, height: v.videoHeight }))
  }

  return (
    <dialog ref={dialog} className={styles.camera} aria-label="Cámara" onClose={(e) => e.target === e.currentTarget && onClose()}>
      <header className={styles.head}>
        <Logo onDark className={styles.logo} />
        {subject ? (
          <p className={styles.subject}><span className={styles.subjectLabel}>Foto</span>{subject}</p>
        ) : null}
      </header>
      <div className={styles.view}>
        <video ref={video} className={styles.video} data-mirror={facing === 'user' || undefined} playsInline muted autoPlay
          onPointerDown={pinch.down} onPointerMove={pinch.move} onPointerUp={focusAt} onPointerCancel={pinch.up} />
        {state === 'live' ? (
          <CameraControls controls={controls} lenses={lenses} active={lensOn} onLens={chooseLens}
            extra={motion.silent || manual !== null ? (
              <TurnTool
                canAsk={motionNeedsAsking() && !asked}
                turn={manual}
                onAsk={() => void askMotion().then(() => setAsked(true))}
                onTurn={setManual}
              />
            ) : null} />
        ) : null}
        {state === 'live' && !canFocus ? (
          // This browser does not let the page focus: the phone's own camera does.
          <button type="button" className={styles.native} onClick={onFallback}>
            <Smartphone size={16} aria-hidden />Cámara del celular
          </button>
        ) : null}
        {ring ? <span key={ring.at} className={styles.ring} style={{ left: ring.x, top: ring.y }} aria-hidden /> : null}
        {state === 'live' && (turn || canFocus) && controls.focus !== 'locked' ? (
          <p className={styles.tip} data-turn={turn || undefined}>
            {turn ? 'Foto horizontal' : canFocus ? <><Focus size={14} aria-hidden />Tocá para enfocar</> : null}
          </p>
        ) : null}
      </div>
      {state === 'starting' ? <p className={styles.status} role="status">Abriendo la cámara…</p> : null}
      {state === 'blocked' ? (
        <div className={styles.blocked} role="alert">
          <p className={styles.blockedTitle}>No pudimos abrir la cámara acá</p>
          <p className={styles.blockedText}>Puede que el navegador no tenga permiso. Abrí la cámara del celular o habilitá el permiso de cámara para Visitario.</p>
          <Button size="lg" onClick={onFallback}><Camera size={20} aria-hidden />Abrir la cámara del celular</Button>
        </div>
      ) : null}
      <div className={styles.bar}>
        <button type="button" className={styles.round} onClick={onClose} aria-label="Cerrar la cámara">
          <X size={24} aria-hidden />
        </button>
        <button type="button" className={styles.shutter} data-turn={turn || undefined} onClick={shoot} disabled={state !== 'live' || shooting} aria-label="Sacar la foto">
          <span className={styles.shutterInner} />
        </button>
        {canSwitch ? (
          <button type="button" className={styles.round} onClick={() => { setDevice(null); setFacing((f) => (f === 'user' ? 'environment' : 'user')) }} aria-label="Cambiar de cámara">
            <RefreshCw size={22} aria-hidden />
          </button>
        ) : <span className={styles.spacer} aria-hidden />}
      </div>
    </dialog>
  )
}
