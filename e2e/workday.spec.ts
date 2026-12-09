import { expect, test } from '@playwright/test'
import { reviewAndAdd } from './support/review'
import { installFakeSupabase, visitRow, type FakeState, atFakeToday } from './support/fake-supabase'

// Written for Monday 12 October: run as if it were that day.
test.beforeEach(({ page }) => atFakeToday(page))

const DATE = '2026-10-12'
const ADDRESSES = ['Amenábar 1260', 'Moldes 1365', 'Tres Arroyos 762', 'Vidal 2044', 'Cabildo 2280']

test('opens an own workday, adds 5 addresses and sees them in order', async ({ page }, info) => {
  const state: FakeState = { workday: null, visits: [], uploads: [] }
  await installFakeSupabase(page, state)
  await page.goto(`/s/workday?date=${DATE}`)

  await expect(page.getByRole('heading', { name: /no tenés jornada/i })).toBeVisible()
  await page.getByRole('button', { name: /Abrir (mi )?jornada/ }).click()
  await expect(page.getByRole('heading', { name: /jornada está abierta/ })).toBeVisible()

  await page.getByRole('button', { name: 'Agregar dirección' }).filter({ visible: true }).first().click()
  await page.getByRole('radio', { name: 'Pegar varias' }).click()
  await page.getByLabel('Direcciones').fill(ADDRESSES.join('\n'))
  await reviewAndAdd(page, 5)

  await expect(page.getByText('0 de 5 visitados')).toBeVisible()
  const region = info.project.name === 'desktop' ? page.getByRole('table', { name: 'Locales de la jornada' }) : page.getByRole('region', { name: 'Locales' })
  const text = await region.innerText()
  const positions = ADDRESSES.map((a) => text.indexOf(a))
  expect(positions.every((p) => p >= 0)).toBe(true)
  expect([...positions].sort((a, b) => a - b)).toEqual(positions)
})

test('addresses an activador adds are located by themselves, though only supervisors edit stores', async ({ page }) => {
  const state: FakeState = { workday: null, visits: [], uploads: [] }
  await installFakeSupabase(page, state)
  await page.goto(`/s/workday?date=${DATE}`)
  await page.getByRole('button', { name: /Abrir (mi )?jornada/ }).click()
  await page.getByRole('button', { name: 'Agregar dirección' }).filter({ visible: true }).first().click()
  await page.getByRole('radio', { name: 'Pegar varias' }).click()
  await page.getByLabel('Direcciones').fill(ADDRESSES.slice(0, 2).join('\n'))
  await reviewAndAdd(page, 2)
  await expect(page.getByText('0 de 2 visitados')).toBeVisible()
  // Each new store is asked to the server once, one after the other.
  await expect.poll(() => state.verifyCalls).toEqual(['s-v1', 's-v2'])
})

test('a visit cannot end without the storefront photo and the store’s answer', async ({ page }) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p1' },
    visits: [visitRow('v1', 0, 'Tres Arroyos 762')],
    uploads: [],
  }
  await installFakeSupabase(page, state)
  await page.goto('/visit/v1')

  const finish = page.getByRole('button', { name: 'Terminar visita' })
  await expect(finish).toBeDisabled()
  await expect(page.getByText('Falta la foto de la fachada. Falta marcar si el local te autorizó.').filter({ visible: true })).toBeVisible()

  // A big phone photo with a GPS tag in its metadata
  const photo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 4000
    canvas.height = 3000
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    const g = ctx.createLinearGradient(0, 0, 4000, 3000)
    g.addColorStop(0, '#5b7f6a')
    g.addColorStop(1, '#d8c9a3')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 4000, 3000)
    // Fine grain like a real photo, from a repeated noise tile (fast to draw)
    const tile = document.createElement('canvas')
    tile.width = 256
    tile.height = 256
    const tctx = tile.getContext('2d')
    if (!tctx) throw new Error('no canvas')
    const noise = tctx.createImageData(256, 256)
    for (let i = 0; i < noise.data.length; i += 4) {
      const n = Math.random() * 255
      noise.data[i] = n
      noise.data[i + 1] = n
      noise.data[i + 2] = n
      noise.data[i + 3] = 40
    }
    tctx.putImageData(noise, 0, 0)
    const pattern = ctx.createPattern(tile, 'repeat')
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(0, 0, 4000, 3000)
    }
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.92))
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsDataURL(blob as Blob)
    })
    return dataUrl.slice(dataUrl.indexOf(',') + 1)
  })
  const jpeg = Buffer.from(photo, 'base64')
  const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x1a]), Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\0GPSLatitude', 'latin1')])
  const withGps = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)])
  expect(withGps.length).toBeGreaterThan(3_500_000)

  await page.locator('input[type=file]').first().setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: withGps })
  await expect(page.getByText(/con la foto de fachada/)).toBeVisible()
  await expect.poll(() => state.uploads.length, { timeout: 15_000 }).toBe(1) // a 4 MB photo is compressed first
  const upload = state.uploads[0]
  expect(upload?.bytes.length).toBeLessThan(400_000)
  expect(upload?.meta.width).toBe(1400)
  expect(upload?.bytes.includes(Buffer.from('Exif'))).toBe(false)
  expect(upload?.bytes.includes(Buffer.from('GPS'))).toBe(false)

  await expect(finish).toBeDisabled()
  await page.getByRole('radio', { name: 'Sí' }).click()
  await expect(finish).toBeEnabled()
  await finish.click()
  // It asks first; cancelling leaves the visit as it was.
  await expect(page.getByRole('alertdialog', { name: '¿Terminar la visita?' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog', { name: '¿Terminar la visita?' })).toBeHidden()
  expect(state.visits[0]?.work_status).toBe('in_progress')
  // A statistic added afterwards, without undoing it, will be in its history (the history is read once finished).
  state.events = [{ id: 1, visit_id: state.visits[0]?.id, kind: 'edited', to_value: 'metrics', occurred_at: '2026-10-12T19:05:00Z', actor_id: 'p1' }]
  await finish.click()
  await page.getByRole('button', { name: 'Sí, terminar' }).click()
  await expect(page).toHaveURL(/\/s\/workday/)
  await expect.poll(() => state.visits[0]?.work_status).toBe('done')

  // Finished by mistake (and approved on its own): undone, back to in progress, after asking.
  Object.assign(state.visits[0] ?? {}, { review_status: 'approved', auto_approved: true })
  // In the app, from the day (a reload would bring back the phone's cached copy for a few seconds).
  await page.getByRole('link', { name: /Tres Arroyos 762/ }).filter({ visible: true }).first().click()
  const undo = page.getByRole('button', { name: 'Deshacer terminada' }).filter({ visible: true }).first()
  // Fixing it does not need undoing it: the finish time stays.
  await expect(page.getByText('Podés corregirla sin deshacerla: la hora en que terminó no cambia.').filter({ visible: true })).toBeVisible()
  await expect(page.getByText('Cambios después: 16:05 estadísticas').filter({ visible: true })).toBeVisible()
  await undo.click()
  await expect(page.getByRole('alertdialog', { name: '¿Deshacer terminada?' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog', { name: '¿Deshacer terminada?' })).toBeHidden()
  expect(state.visits[0]?.work_status).toBe('done')
  await undo.click()
  await page.getByRole('button', { name: 'Sí, deshacer' }).click()
  await expect.poll(() => state.visits[0]?.work_status).toBe('in_progress')
  await expect(page.getByRole('button', { name: 'Terminar visita' }).filter({ visible: true }).first()).toBeVisible()
})

test('photos never make the merchandiser wait: the visit goes on while they upload', async ({ page }) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p1' },
    visits: [visitRow('v1', 0, 'Tres Arroyos 762')],
    uploads: [],
    uploadDelayMs: 4_000,
  }
  await installFakeSupabase(page, state)
  await page.goto('/visit/v1')

  const photo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1200
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = '#5b7f6a'
    ctx.fillRect(0, 0, 1600, 1200)
    const url = canvas.toDataURL('image/jpeg', 0.9)
    return url.slice(url.indexOf(',') + 1)
  })
  await page.locator('input[type=file]').first().setInputFiles({ name: 'IMG_0002.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') })

  // Right away, long before the 4 s upload ends: the photo, the arrival and the started visit.
  await expect(page.getByRole('button', { name: 'Ver la foto de la fachada (subiendo)' })).toBeVisible({ timeout: 1_500 })
  await expect(page.getByText(/con la foto de fachada/)).toBeVisible({ timeout: 1_500 })
  expect(state.uploads).toHaveLength(0)

  // The merchandiser keeps working; ending the visit waits for the photo by itself.
  await page.getByRole('radio', { name: 'Sí' }).click()
  await page.getByRole('button', { name: 'Terminar visita' }).click()
  await page.getByRole('button', { name: 'Sí, terminar' }).click()
  await expect(page).toHaveURL(/\/s\/workday/, { timeout: 10_000 })
  // Sent in order in the background: the photo first, then the finished visit.
  await expect.poll(() => state.uploads.length, { timeout: 10_000 }).toBe(1)
  await expect.poll(() => state.visits[0]?.work_status).toBe('done')
})

test('changing the date keeps the header; days of the week are instant, others keep the day until they arrive', async ({ page }) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p1' },
    visits: [visitRow('v1', 0, 'Tres Arroyos 762')],
    uploads: [],
  }
  await installFakeSupabase(page, state)
  await page.goto(`/s/workday?date=${DATE}`)
  await expect(page.getByText('Tres Arroyos 762').first()).toBeVisible()
  const greeting = await page.getByRole('heading', { level: 1 }).elementHandle()
  await page.waitForLoadState('networkidle') // the week is prefetched
  state.workdayDelayMs = 1_500

  // Same week: already loaded, no wait.
  const week = page.getByRole('navigation', { name: 'Días de la semana' })
  await week.getByRole('button', { name: /^martes 13 de octubre/i }).click()
  await expect(page.getByText('Todavía no hay jornada para este día')).toBeVisible({ timeout: 500 })
  await week.getByRole('button', { name: /^lunes 12 de octubre/i }).click()
  await expect(page.getByText('Tres Arroyos 762').first()).toBeVisible({ timeout: 500 })

  // Another week: the new date shows at once and the current day stays, busy, until it arrives.
  await week.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(page.getByText(/lunes 19 de octubre/i).first()).toBeVisible({ timeout: 500 })
  await expect(page.locator('[aria-busy="true"]').getByText('Tres Arroyos 762').first()).toBeAttached()
  await expect(page.getByText('Todavía no hay jornada para este día')).toBeVisible({ timeout: 5_000 })
  expect(await greeting?.evaluate((el) => el.isConnected)).toBe(true)
})

test('the storefront photo can come from the gallery: it marks the arrival and leaves without location', async ({ page }, info) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p1' },
    visits: [visitRow('v1', 0, 'Tres Arroyos 762')],
    uploads: [],
  }
  await installFakeSupabase(page, state)
  await page.goto('/visit/v1')
  const photo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 600
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = '#8a6f5b'
    ctx.fillRect(0, 0, 800, 600)
    const url = canvas.toDataURL('image/jpeg', 0.9)
    return url.slice(url.indexOf(',') + 1)
  })
  const gallery = page.getByRole('button', { name: 'Marcar llegada con una foto de la galería' })
  await expect(gallery).toContainText('Elegir de la galería')
  await page.screenshot({ path: `test-results/arrival-gallery-${info.project.name}.png` })
  const chooser = page.waitForEvent('filechooser')
  await gallery.click()
  const picker = await chooser
  expect(await picker.element().getAttribute('capture')).toBeNull() // the gallery, not the camera
  await picker.setFiles({ name: 'IMG_0420.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') })

  await expect(page.getByText(/con la foto de fachada/)).toBeVisible()
  await expect.poll(() => state.uploads.length).toBe(1)
  expect(state.uploads[0]?.meta.kind).toBe('storefront')
  expect(state.uploads[0]?.bytes.includes(Buffer.from('Exif'))).toBe(false)
  await expect(gallery).toHaveCount(0)
})

test('the after photo of a display can come from the gallery: the display is arranged', async ({ page }, info) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p1' },
    visits: [visitRow('v1', 0, 'Moldes 1365', { consent: 'yes', work_status: 'in_progress', display: [{ id: 'd1', display_type_id: 1, reference: 'Fernet', source: 'found', sort_order: 0, deleted_at: null }] })],
    uploads: [],
  }
  await installFakeSupabase(page, state)
  await page.goto('/visit/v1')
  await page.getByText('Puntera').first().click()
  const gallery = page.getByRole('button', { name: 'Elegir de la galería' })
  await expect(page.getByRole('button', { name: 'Sacar foto del después' })).toBeVisible()
  await page.screenshot({ path: `test-results/after-gallery-${info.project.name}.png` })
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 600
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = '#5b7f6a'
    ctx.fillRect(0, 0, 800, 600)
    const url = canvas.toDataURL('image/jpeg', 0.9)
    return url.slice(url.indexOf(',') + 1)
  })
  const chooser = page.waitForEvent('filechooser')
  await gallery.click()
  const picker = await chooser
  expect(await picker.element().getAttribute('capture')).toBeNull() // the gallery, not the camera
  await picker.setFiles({ name: 'despues.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') })
  await expect(page.getByText('Acomodada').first()).toBeVisible()
  await expect.poll(() => state.uploads.map((u) => u.meta.kind)).toEqual(['after'])
  await expect(page.getByRole('button', { name: 'Elegir foto del después de la galería' })).toBeVisible() // more after photos, from either
})

test('with the day under way, the phone shares where it is with the supervisor, and says so', async ({ page, context }) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p9' },
    visits: [
      visitRow('v1', 0, 'Amenábar 1260', { work_status: 'in_progress', arrived_at: `${DATE}T11:40:00-03:00` }),
      visitRow('v2', 1, 'Moldes 1365'),
    ],
    uploads: [],
  }
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: -34.5612, longitude: -58.4561, accuracy: 8 })
  await installFakeSupabase(page, state)
  await page.goto('/s/workday')
  await expect(page.getByText('Tu supervisor ve tu ubicación mientras la jornada está en curso.')).toBeVisible()
  await expect.poll(() => state.shared?.length ?? 0).toBeGreaterThan(0)
  expect(state.shared?.[0]).toMatchObject({ p_workday: 'w1', p_lat: -34.5612, p_lng: -58.4561, p_accuracy: 8 })
  expect(String(state.shared?.[0]?.p_device)).toMatch(/^[0-9a-f-]{36}$/)
})

test('before the day starts nothing is shared, and the activador is told what will be', async ({ page, context }) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p9' },
    visits: [visitRow('v1', 0, 'Amenábar 1260'), visitRow('v2', 1, 'Moldes 1365')],
    uploads: [],
  }
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: -34.5612, longitude: -58.4561, accuracy: 8 })
  await installFakeSupabase(page, state)
  await page.goto('/s/workday')
  await expect(page.getByText('Cuando empieces la jornada, tu supervisor va a ver tu ubicación hasta que la termines.')).toBeVisible()
  await page.waitForTimeout(1500)
  expect(state.shared ?? []).toHaveLength(0)
})

test('without permission for the location, the activador is told the supervisor cannot see their path', async ({ page }) => {
  const state: FakeState = {
    workday: { id: 'w1', company_id: 'c1', work_date: DATE, status: 'published', created_by: 'p9' },
    visits: [visitRow('v1', 0, 'Amenábar 1260', { work_status: 'in_progress', arrived_at: `${DATE}T11:40:00-03:00` }), visitRow('v2', 1, 'Moldes 1365')],
    uploads: [],
  }
  await installFakeSupabase(page, state)
  await page.goto('/s/workday')
  await expect(page.getByText('Tu celular no da permiso de ubicación', { exact: false })).toBeVisible()
})
