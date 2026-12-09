import type { Page } from '@playwright/test'

/**
 * The test camera with the controls a phone gives (Chromium's fake one has none): its
 * capabilities, the constraints the page applies (kept in `window.__applied`), and the
 * cameras listed. A camera asked by id opens the fake one, reporting that id.
 */
export async function fakeCameraControls(page: Page, caps: Record<string, unknown>, cameras: { deviceId: string; label: string }[] = []) {
  await page.addInitScript(([capabilities, list]) => {
    const w = window as unknown as { __applied: Record<string, unknown>[]; __opened: string[] }
    w.__applied = []
    w.__opened = []
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: async (c: MediaStreamConstraints) => {
        const video = (typeof c.video === 'object' ? c.video : {}) as { deviceId?: { exact?: string } }
        const id = video.deviceId?.exact ?? 'main'
        w.__opened.push(id)
        const stream = await real({ audio: false, video: true })
        const track = stream.getVideoTracks()[0]
        if (!track) return stream
        const settings: Record<string, unknown> = { deviceId: id, zoom: 1, exposureCompensation: 0, focusDistance: 1 }
        track.getCapabilities = () => capabilities as MediaTrackCapabilities
        const own = track.getSettings.bind(track)
        track.getSettings = () => ({ ...own(), ...settings }) as MediaTrackSettings
        track.applyConstraints = async (set?: MediaTrackConstraints) => {
          const one = (set?.advanced?.[0] ?? {}) as Record<string, unknown>
          w.__applied.push(one)
          Object.assign(settings, one)
        }
        return stream
      },
    })
    if (list.length) {
      Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', {
        configurable: true,
        value: async () => list.map((d) => ({ ...d, kind: 'videoinput', groupId: '', toJSON: () => d })),
      })
    }
  }, [caps, cameras] as const)
}
