import { expect, test } from '@playwright/test'
import { FAKE_TODAY, atFakeToday, installFakeSupabase, visitRow, type FakeState } from './support/fake-supabase'

// A fake camera: Chromium plays a test pattern as the video and never asks.
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } })
test.beforeEach(({ page }) => atFakeToday(page))

const state = (): FakeState => ({
  workday: { id: 'w1', company_id: 'c1', work_date: FAKE_TODAY, status: 'published', created_by: 'p1' },
  visits: [visitRow('v1', 0, 'Gorostiaga 1708', { work_date: FAKE_TODAY, consent: 'yes' })],
  uploads: [],
})

test('on the phone the storefront photo is taken inside Visitario, without leaving the app', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile', 'phones only: the computer opens its files')
  await context.grantPermissions(['camera'])
  const s = state()
  await installFakeSupabase(page, s)
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Marcar llegada con la foto de la fachada' }).click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  await expect(camera).toBeVisible()
  const shutter = camera.getByRole('button', { name: 'Sacar la foto' })
  await expect(shutter).toBeEnabled()
  await page.screenshot({ path: 'test-results/camera-mobile.png' })
  await shutter.click()
  await expect(camera).toBeHidden()
  await expect(page.getByText(/con la foto de fachada/)).toBeVisible()
  await expect.poll(() => s.uploads.map((u) => u.meta.kind)).toEqual(['storefront'])
  // Taken straight at the kept size: the camera's own frame size (never above 1400 px), one JPEG.
  const meta = s.uploads[0]?.meta as { width: number; height: number }
  expect(Math.max(meta.width, meta.height)).toBeLessThanOrEqual(1400)
  expect(meta.width).toBeGreaterThan(0)
})

test('held sideways it says the photo goes out lying down; a tap focuses where the phone allows it', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile', 'phones only')
  await context.grantPermissions(['camera'])
  await installFakeSupabase(page, state())
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Sacar la foto de la fachada' }).click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  await expect(camera.getByRole('button', { name: 'Sacar la foto' })).toBeEnabled()
  const tilt = (x: number, y: number) => page.evaluate(([gx, gy]) => {
    window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: gx, y: gy, z: 0 } }))
  }, [x, y] as const)
  await tilt(-9.6, 0.5)
  await expect(camera.getByText('Foto horizontal')).toBeVisible()
  await page.screenshot({ path: 'test-results/camera-sideways-mobile.png' })
  await tilt(0.2, 9.7)
  await expect(camera.getByText('Foto horizontal')).toHaveCount(0)
  // The tilt is read: nothing to say by hand.
  await expect(camera.getByRole('button', { name: /Foto horizontal|Detectar/ })).toHaveCount(0)
  // The test camera cannot focus: the phone's own camera is one tap away.
  const chooser = page.waitForEvent('filechooser')
  await camera.getByRole('button', { name: 'Cámara del celular' }).click()
  expect(await (await chooser).element().getAttribute('capture')).toBe('environment')
})

test('closing the camera takes nothing', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile', 'phones only')
  await context.grantPermissions(['camera'])
  const s = state()
  await installFakeSupabase(page, s)
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Sacar la foto de la fachada' }).click()
  await page.getByRole('dialog', { name: 'Cámara' }).getByRole('button', { name: 'Cerrar la cámara' }).click()
  await expect(page.getByRole('dialog', { name: 'Cámara' })).toBeHidden()
  expect(s.uploads).toHaveLength(0)
})

test('without camera access it offers the phone’s camera app', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phones only')
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) })
  })
  await installFakeSupabase(page, state())
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Marcar llegada con la foto de la fachada' }).click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  await expect(camera.getByText('No pudimos abrir la cámara acá')).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await camera.getByRole('button', { name: 'Abrir la cámara del celular' }).click()
  expect(await (await chooser).element().getAttribute('capture')).toBe('environment')
})

test('on the computer the button opens the files, as before', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'computer only')
  await installFakeSupabase(page, state())
  await page.goto('/visit/v1')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Marcar llegada con la foto de la fachada' }).click()
  await chooser
  await expect(page.getByRole('dialog', { name: 'Cámara' })).toHaveCount(0)
})

test('if the phone closed the app while choosing a photo, the visit says so once', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e.marked')) return
    sessionStorage.setItem('e2e.marked', '1')
    sessionStorage.setItem('visitario.picking', JSON.stringify({ path: '/visit/v1', at: Date.now() }))
  })
  await installFakeSupabase(page, state())
  await page.goto('/visit/v1')
  await expect(page.getByText('El celular cerró Visitario mientras elegías la foto', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Entendido' }).click()
  await expect(page.getByText('La foto no llegó')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Marcar llegada con la foto de la fachada' }).first()).toBeAttached()
  await expect(page.getByText('La foto no llegó')).toHaveCount(0)
})

test('from the shutter until the photo is in the visit, the button says it is being saved', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mobile', 'phones only')
  await context.grantPermissions(['camera'])
  // A slow phone, and one without the worker: the page encodes, and takes a second and a half.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'OffscreenCanvas', { value: undefined })
    const encode = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (cb, ...rest) {
      encode.call(this, (b) => setTimeout(() => cb(b), 1500), ...rest)
    }
  })
  const s = state()
  await installFakeSupabase(page, s)
  await page.goto('/visit/v1')
  const arrive = page.getByRole('button', { name: 'Marcar llegada con la foto de la fachada' })
  await arrive.click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  await camera.getByRole('button', { name: 'Sacar la foto' }).click()
  await expect(camera).toBeHidden()
  await expect(arrive).toHaveAttribute('aria-busy', 'true')
  await expect(arrive.getByText('Guardando foto')).toBeVisible()
  await page.screenshot({ path: 'test-results/photo-saving-mobile.png' })
  await expect(page.getByText(/con la foto de fachada/)).toBeVisible()
  await expect.poll(() => s.uploads.map((u) => u.meta.kind)).toEqual(['storefront'])
})
