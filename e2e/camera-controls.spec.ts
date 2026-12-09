import { expect, test, type Page } from '@playwright/test'
import { FAKE_TODAY, atFakeToday, installFakeSupabase, visitRow, type FakeState } from './support/fake-supabase'
import { fakeCameraControls } from './support/fake-camera'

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

const applied = (page: Page) => page.evaluate(() => (window as unknown as { __applied: Record<string, unknown>[] }).__applied)
const opened = (page: Page) => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)

async function openCamera(page: Page) {
  await page.goto('/visit/v1')
  await page.getByRole('button', { name: 'Sacar la foto de la fachada' }).click()
  const camera = page.getByRole('dialog', { name: 'Cámara' })
  await expect(camera.getByRole('button', { name: 'Sacar la foto' })).toBeEnabled()
  return camera
}

test('Android: lenses, focus fixed by a tap or by hand, the light and the flashlight', async ({ page, context }) => {
  await context.grantPermissions(['camera'])
  await fakeCameraControls(page, {
    zoom: { min: 0.6, max: 8, step: 0.1 }, focusMode: ['manual', 'single-shot', 'continuous'], focusDistance: { min: 0.1, max: 10, step: 0.1 },
    pointsOfInterest: true, exposureCompensation: { min: -2, max: 2, step: 0.1 }, torch: true,
  })
  await installFakeSupabase(page, state())
  const camera = await openCamera(page)

  // Focusing by itself to start, at 1x.
  const lenses = camera.getByRole('group', { name: 'Lentes' })
  await expect(lenses.getByRole('button')).toHaveText(['0.6x', '1x', '2x'])
  await expect(lenses.getByRole('button', { name: 'Lente 1x' })).toHaveAttribute('aria-pressed', 'true')
  expect(await applied(page)).toContainEqual({ focusMode: 'continuous' })
  await expect(camera.getByText('Fachada')).toBeVisible()
  // A lens change glides through the zooms in between, and ends exactly on the lens.
  await lenses.getByRole('button', { name: 'Lente 0.6x' }).click()
  await expect(lenses.getByRole('button', { name: 'Lente 0.6x' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await applied(page)).at(-1)).toEqual({ zoom: 0.6 })
  const glided = (await applied(page)).map((a) => a.zoom).filter((z): z is number => typeof z === 'number' && z > 0.6 && z < 1)
  expect(glided.length).toBeGreaterThan(1)

  // A tap fixes the focus there: it no longer hunts until "Auto".
  await camera.locator('video').click({ position: { x: 120, y: 260 } })
  await expect(camera.getByRole('status').filter({ hasText: 'Enfoque fijo' })).toBeVisible()
  expect((await applied(page)).at(-1)).toMatchObject({ focusMode: 'single-shot', pointsOfInterest: [{ x: expect.any(Number), y: expect.any(Number) }] })
  await page.screenshot({ path: 'test-results/camera-locked-mobile.png' })
  await camera.getByRole('button', { name: 'Auto' }).click()
  await expect(camera.getByText('Enfoque fijo')).toHaveCount(0)
  expect((await applied(page)).at(-1)).toEqual({ focusMode: 'continuous' })

  // Lighter, by the slider; back with "Auto".
  await camera.getByRole('button', { name: 'Luz' }).click()
  await camera.getByRole('slider', { name: /Luz/ }).fill('1')
  await expect(camera.getByText('+1.0')).toBeVisible()
  expect((await applied(page)).at(-1)).toEqual({ exposureCompensation: 1 })
  await page.screenshot({ path: 'test-results/camera-light-mobile.png' })
  await camera.getByRole('button', { name: 'Auto' }).click()
  expect((await applied(page)).at(-1)).toEqual({ exposureCompensation: 0 })

  // Focus by hand, near to far.
  await camera.getByRole('button', { name: 'Enfoque a mano' }).click()
  await camera.getByRole('slider', { name: /Enfoque/ }).fill('0.5')
  expect((await applied(page)).at(-1)).toEqual({ focusMode: 'manual', focusDistance: 0.5 })
  await expect(camera.getByText('a mano', { exact: true })).toBeVisible()

  await camera.getByRole('button', { name: 'Linterna' }).click()
  await expect(camera.getByRole('button', { name: 'Linterna' })).toHaveAttribute('aria-pressed', 'true')
  expect((await applied(page)).at(-1)).toEqual({ torch: true })

  // Two fingers zoom in, as the phone's camera.
  const box = await camera.locator('video').boundingBox()
  if (!box) throw new Error('no video')
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const cdp = await page.context().newCDPSession(page)
  const fingers = (d: number) => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(30) })
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(30 + i * 15) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => Number((await applied(page)).filter((a) => 'zoom' in a).at(-1)?.zoom)).toBeGreaterThan(1)
  await page.screenshot({ path: 'test-results/camera-controls-mobile.png' })

  await camera.getByRole('button', { name: 'Sacar la foto' }).click()
  await expect(camera).toBeHidden()
})

test('iPhone: each lens is its own camera; without focus controls, the phone’s camera is one tap away', async ({ page, context }) => {
  await context.grantPermissions(['camera'])
  await fakeCameraControls(page, { zoom: { min: 1, max: 1.5, step: 0.1 } }, [
    { deviceId: 'main', label: 'Cámara trasera' },
    { deviceId: 'ultra', label: 'Cámara trasera ultra gran angular' },
    { deviceId: 'tele', label: 'Cámara trasera teleobjetivo' },
    { deviceId: 'front', label: 'Cámara frontal' },
  ])
  await installFakeSupabase(page, state())
  const camera = await openCamera(page)
  const lenses = camera.getByRole('group', { name: 'Lentes' })
  await expect(lenses.getByRole('button')).toHaveText(['0.5x', '1x', 'Tele'])
  await expect(camera.getByRole('button', { name: 'Luz' })).toHaveCount(0)
  await expect(camera.getByRole('button', { name: 'Cámara del celular' })).toBeVisible()

  await lenses.getByRole('button', { name: 'Lente 0.5x' }).click()
  await expect(lenses.getByRole('button', { name: 'Lente 0.5x' })).toHaveAttribute('aria-pressed', 'true')
  expect(await opened(page)).toEqual(['main', 'ultra'])
  await lenses.getByRole('button', { name: 'Lente 1x' }).click()
  await expect(lenses.getByRole('button', { name: 'Lente 1x' })).toHaveAttribute('aria-pressed', 'true')
  expect(await opened(page)).toEqual(['main', 'ultra', 'main'])
  await page.screenshot({ path: 'test-results/camera-lenses-mobile.png' })
})
