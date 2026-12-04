import { expect, test } from '@playwright/test'
import { atFakeToday, installFakeSupabase, visitRow, type FakeState } from './support/fake-supabase'

const TODAY = '2026-10-12'
const supervisor = [{ id: 'm1', company_id: 'c1', roles: ['supervisor'], status: 'active', starts_on: '2026-10-01', company: { name: 'Panda', kind: 'distributor' } }]
const ofLucia = { merchandiser_id: 'p2', merchandiser: { first_name: 'Lucía', last_name: 'Gómez' }, workday_id: 'w-p2', work_date: TODAY, source: 'assigned', added_by: 'p1', adder: { first_name: 'Martín' } }
// Along Cabildo, about 500 m apart.
const at = (id: string, address: string, n: number) => ({ id: `s-${id}`, name: null, address, area: 'Belgrano', customer_number: null, lat: -34.57 + n * 0.0045, lng: -58.45, location_status: 'verified' })

test.beforeEach(({ page }) => atFakeToday(page))

const day = (): FakeState => ({
  workday: null,
  uploads: [],
  memberships: supervisor,
  people: [{ id: 'p2', first_name: 'Lucía', last_name: 'Gómez' }, { id: 'p3', first_name: 'Pablo', last_name: 'Ruiz' }],
  workdays: [{ id: 'w-p2', company_id: 'c1', merchandiser_id: 'p2', work_date: TODAY, status: 'published' }],
  visits: [
    visitRow('v1', 0, 'Tres Arroyos 762', { ...ofLucia, store: at('v1', 'Tres Arroyos 762', 0), work_status: 'done', arrived_at: `${TODAY}T10:02:00-03:00`, finished_at: `${TODAY}T10:40:00-03:00` }),
    visitRow('v2', 1, 'Juramento 2101', { ...ofLucia, store: at('v2', 'Juramento 2101', 1), work_status: 'in_progress', arrived_at: `${TODAY}T11:05:00-03:00` }),
    visitRow('v3', 2, 'Cuba 1940', { ...ofLucia, store: at('v3', 'Cuba 1940', 2) }),
    visitRow('v4', 3, 'Moldes 1365', { ...ofLucia, store: at('v4', 'Moldes 1365', 3) }),
  ],
})

async function blankStreets(page: import('@playwright/test').Page) {
  await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef0ea' } }] } }))
}

test('the supervisor checks the stops not started and hands them to another activador', async ({ page }, info) => {
  const state = day()
  await installFakeSupabase(page, state, 'supervisor')
  await page.goto('/s/today/p2')
  const list = page.getByRole('region', { name: 'Locales de Lucía en su orden' })
  await expect(list.getByText('Moldes 1365')).toBeVisible()

  await page.getByRole('button', { name: 'Pasar locales a otro activador' }).click()
  // Only what Lucía did not start can go.
  await expect(list.getByRole('checkbox')).toHaveCount(2)
  await expect(list.getByRole('checkbox', { name: /Tres Arroyos|Juramento/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pasar a…' })).toBeDisabled()
  await page.getByRole('button', { name: 'Todos' }).click()
  await expect(page.getByText('2 locales para pasar')).toBeVisible()
  await list.getByRole('checkbox', { name: 'Pasar Moldes 1365' }).uncheck()
  await expect(page.getByText('1 local para pasar')).toBeVisible()
  await page.screenshot({ path: `test-results/move-pick-${info.project.name}.png`, fullPage: true })

  await page.getByRole('button', { name: 'Pasar a…' }).click()
  const sheet = page.getByRole('dialog', { name: 'Pasar 1 local' })
  await expect(sheet.getByRole('radio', { name: /Lucía/ })).toHaveCount(0)
  await sheet.getByRole('radio', { name: /Pablo Ruiz/ }).check()
  await expect(sheet.getByText('Sin jornada ese día: se la creamos')).toBeVisible()
  await page.screenshot({ path: `test-results/move-sheet-${info.project.name}.png` })
  await sheet.getByRole('button', { name: 'Pasar a Pablo' }).click()

  await expect(page.getByText('Pasamos 1 local a la jornada de Pablo.')).toBeVisible()
  expect(state.moved).toEqual([{ ids: ['v3'], to: 'p3' }])
  await expect(list.getByText('Cuba 1940')).toHaveCount(0)
  await expect(list.getByRole('checkbox')).toHaveCount(0)
  await page.getByRole('link', { name: 'Ver su jornada' }).click()
  await expect(page.getByRole('heading', { name: 'Jornada de Pablo Ruiz' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Locales de Pablo en su orden' }).getByText('Cuba 1940')).toBeVisible()
})

const openMap = async (page: import('@playwright/test').Page) => {
  const show = page.getByRole('button', { name: 'Ver en el mapa' })
  if (await show.isVisible()) await show.click()
  await expect(page.getByRole('region', { name: 'Mapa del recorrido' })).toBeVisible()
}

test('the supervisor’s map draws the day by streets, as the activador sees it', async ({ page }, info) => {
  await blankStreets(page)
  const line: [number, number][] = [[-58.45, -34.57], [-58.452, -34.566], [-58.45, -34.5565]]
  // Without a route of hers for these stops: that order is drawn by streets.
  const state: FakeState = { ...day(), route: { ids: [], km: 0, minutes: 0 }, fixedLine: line }
  await installFakeSupabase(page, state, 'supervisor')
  await page.goto('/s/today/p2')
  await openMap(page)
  await expect.poll(() => state.routeAsked?.length ?? 0).toBe(1)
  expect(state.routeAsked?.[0]).toMatchObject({ fixed: true, mode: 'walking', stops: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }, { id: 'v4' }] })
  await page.screenshot({ path: `test-results/member-day-streets-${info.project.name}.png`, fullPage: true })

  // With the route she saved for these very stops in this order: hers, nothing asked.
  const saved: FakeState = { ...day(), routePlan: { workday_id: 'w-p2', stop_ids: ['v1', 'v2', 'v3', 'v4'], km: 2, minutes: 30, by_street: true, line, mode: 'driving', from_origin: false, custom: false, updated_at: `${TODAY}T09:00:00-03:00` } }
  await installFakeSupabase(page, saved, 'supervisor')
  await page.goto('/s/today/p2')
  await openMap(page)
  await page.waitForTimeout(500)
  expect(saved.routeAsked ?? []).toHaveLength(0)
})
