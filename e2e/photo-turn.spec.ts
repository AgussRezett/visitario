import { expect, test } from '@playwright/test'
import { FAKE_TODAY, atFakeToday, installFakeSupabase, visitRow, type FakeState } from './support/fake-supabase'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } })
test.beforeEach(({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phones only: the computer opens its files')
  return atFakeToday(page)
})

const state = (): FakeState => ({
  workday: { id: 'w1', company_id: 'c1', work_date: FAKE_TODAY, status: 'published', created_by: 'p1' },
  visits: [visitRow('v1', 0, 'Gorostiaga 1708', { work_date: FAKE_TODAY, consent: 'yes' })],
  uploads: [],
})

test('when the phone’s tilt can’t be read, a tap says the photo is sideways, and which way', async ({ page, context }) => {
  await context.grantPermissions(['camera'])
  await installFakeSupabase(page, state())
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Sacar la foto de la fachada' }).click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  await expect(camera.getByRole('button', { name: 'Sacar la foto' })).toBeEnabled()
  // No tilt arrives (the test browser has none): after a moment the camera offers to read it,
  // and if it still doesn't come, to say it by hand.
  // (Only where the browser asks for the tilt: newer Chromium does, like Safari.)
  const detect = camera.getByRole('button', { name: 'Detectar foto horizontal' })
  const sidewaysOrAsk = camera.getByRole('button', { name: /^(Foto horizontal|Detectar foto horizontal)/ })
  await expect(sidewaysOrAsk).toBeVisible()
  if (await detect.isVisible()) await detect.click()
  const sideways = camera.getByRole('button', { name: /^Foto horizontal/ })
  await expect(sideways).toHaveAttribute('aria-pressed', 'false')
  await sideways.click()
  await expect(camera.getByRole('button', { name: 'Foto horizontal, girada a la derecha' })).toHaveAttribute('aria-pressed', 'true')
  await expect(camera.getByText('Foto horizontal', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/camera-turn-by-hand-mobile.png' })
  await camera.getByRole('button', { name: 'Foto horizontal, girada a la derecha' }).click()
  await camera.getByRole('button', { name: 'Foto horizontal, girada a la izquierda' }).click()
  await expect(sideways).toHaveAttribute('aria-pressed', 'false')
})

test('iPhone: the camera asks to read the tilt from a tap, and then knows by itself', async ({ page, context }) => {
  await context.grantPermissions(['camera'])
  await page.addInitScript(() => {
    const w = window as unknown as { __asked: number }
    w.__asked = 0
    // As Safari: the tilt only flows once allowed, and allowing needs a tap.
    Object.defineProperty(DeviceMotionEvent, 'requestPermission', {
      configurable: true,
      value: async () => {
        w.__asked += 1
        if (w.__asked < 2) return 'denied' // the first ask (opening the camera) went unanswered
        setInterval(() => window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 0.2, y: -9.7, z: 0 } })), 100)
        return 'granted'
      },
    })
  })
  await installFakeSupabase(page, state())
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Sacar la foto de la fachada' }).click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  const ask = camera.getByRole('button', { name: 'Detectar foto horizontal' })
  await expect(ask).toBeVisible()
  await ask.click()
  await expect(ask).toHaveCount(0)
  await expect(camera.getByRole('button', { name: /^Foto horizontal/ })).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(2)
})

test('a photo taken can be turned: the turned photo replaces it, in its place', async ({ page, context }) => {
  await context.grantPermissions(['camera'])
  const s = state()
  await installFakeSupabase(page, s)
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Marcar llegada con la foto de la fachada' }).click()
  await page.getByRole('dialog', { name: 'Cámara' }).getByRole('button', { name: 'Sacar la foto' }).click()
  await expect.poll(() => s.uploads.length).toBe(1)
  const first = s.uploads[0]?.meta as { width: number; height: number }

  await page.getByRole('button', { name: 'Fachada', exact: true }).filter({ visible: true }).first().click()
  await page.getByRole('button', { name: 'Girar' }).click()
  const sheet = page.getByRole('dialog', { name: 'Girar foto' })
  await expect(sheet.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await sheet.getByRole('button', { name: 'Derecha' }).click()
  await sheet.getByRole('button', { name: 'Derecha' }).click()
  await sheet.getByRole('button', { name: 'Izquierda' }).click()
  await expect(sheet.getByText(/Girada a la derecha/)).toBeVisible()
  await page.waitForTimeout(400) // the turn glides
  await page.screenshot({ path: 'test-results/photo-turn-mobile.png' })
  await sheet.getByRole('button', { name: 'Guardar' }).click()

  // The turned photo: the same, standing the other way; it replaces the first one.
  await expect.poll(() => s.uploads.length).toBe(2)
  const turned = s.uploads[1]?.meta as { width: number; height: number; kind: string }
  expect([turned.width, turned.height, turned.kind]).toEqual([first.height, first.width, 'storefront'])
})
