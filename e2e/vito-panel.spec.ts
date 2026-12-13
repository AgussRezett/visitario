import { expect, test } from '@playwright/test'
import { atFakeToday, installFakeSupabase, type FakeState } from './support/fake-supabase'

// Vito beside the screen (computer), knowing what the person is looking at; and what comes
// with each answer: where to go on, a chart, "¿te sirvió?".

const supervisor = [{ id: 'm1', company_id: 'c1', roles: ['supervisor'], status: 'active', starts_on: '2026-10-01', company: { name: 'Panda', kind: 'distributor' } }]
const LUCIA = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const state = (extra: Partial<FakeState> = {}): FakeState => ({
  workday: null, visits: [], uploads: [], memberships: supervisor, people: [{ id: LUCIA, first_name: 'Lucía', last_name: 'Gómez' }], ...extra,
})

test.beforeEach(({ page }) => atFakeToday(page))

test('on a computer Vito opens beside the screen, knows it, and stays while moving around', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'The panel is for computers; a phone opens the page')
  const s = state({ vitoAnswers: ['Lucía viene bien: 5 de 6.', 'Hoy el equipo va 12 de 20.'] })
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto(`/s/today/${LUCIA}`)
  await page.getByRole('link', { name: 'Preguntale a Vito' }).last().click()
  const panel = page.getByRole('complementary', { name: 'Vito' })
  await expect(panel).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/s/today/${LUCIA}`))
  await expect(panel.getByText('Mirando: Esta jornada')).toBeVisible()
  await expect(panel.getByText('¿Qué querés saber de esta jornada?')).toBeVisible()
  // The floating button gives way to the panel (the one left is the day's own).
  await expect(page.getByRole('link', { name: 'Preguntale a Vito', exact: true })).toHaveCount(1)
  await expect(page.getByRole('main').getByRole('link', { name: 'Preguntale a Vito' })).toHaveCount(1)

  await panel.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Cómo viene?')
  await panel.getByRole('button', { name: 'Enviar' }).click()
  await expect(panel.getByText('Lucía viene bien: 5 de 6.')).toBeVisible()
  expect(s.vitoAsked?.[0]).toMatchObject({ message: '¿Cómo viene?', context: { kind: 'member_day', person: LUCIA } })
  await page.screenshot({ path: `test-results/vito-panel-${info.project.name}.png` })

  // Another screen: same conversation, the new screen as context; the chip can be dropped.
  await page.goto('/s/today')
  await expect(panel.getByText('Lucía viene bien: 5 de 6.')).toBeVisible()
  await expect(panel.getByText('Mirando: Hoy en el equipo')).toBeVisible()
  await panel.getByRole('button', { name: 'Preguntar sin tener en cuenta esta pantalla' }).click()
  await panel.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Y el equipo?')
  await panel.getByRole('textbox', { name: 'Preguntale a Vito' }).press('Enter')
  await expect(panel.getByText('Hoy el equipo va 12 de 20.')).toBeVisible()
  expect(s.vitoAsked?.[1]).toMatchObject({ context: null, conversation: s.vitoAsked?.[0] && expect.any(String) })

  // Bigger, in its page, with the same conversation; Escape closes the panel elsewhere.
  await panel.getByRole('link', { name: 'Abrir en pantalla completa' }).click()
  await expect(page).toHaveURL(/\/s\/vito\?c=/)
  await expect(page.getByRole('complementary', { name: 'Vito' })).toHaveCount(0)
  await page.goBack()
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})

test('from an activador’s day on a computer, the question comes written in the panel', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'The panel is for computers')
  const s = state()
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto(`/s/today/${LUCIA}`)
  await page.getByRole('main').getByRole('link', { name: 'Preguntale a Vito' }).click()
  const box = page.getByRole('complementary', { name: 'Vito' }).getByRole('textbox', { name: 'Preguntale a Vito' })
  await expect(box).toHaveValue(/^¿Cómo viene la jornada de Lucía Gómez del \d+\/\d+\?$/)
  await expect(box).toBeFocused()
  expect(s.vitoAsked ?? []).toHaveLength(0)
})

test('an answer brings where to go on, a chart (or its table), and asks if it helped', async ({ page }, info) => {
  const chart = '```chart\n{"tipo":"barras","titulo":"Activaciones del mes","etiquetas":["Agustín","Diego"],"series":[{"nombre":"Activaciones","valores":[66,49]}]}\n```'
  const s = state({
    vitoAnswers: [{ text: `Hay 3 visitas para revisar. Agustín va primero:\n\n${chart}`, tools: [{ name: 'visitas_para_revisar', ok: true, link: '/s/review' }, { name: 'resultados_por_activador', ok: true, link: '/s/reports' }] }],
  })
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/vito')
  await page.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Qué tengo pendiente?')
  await page.getByRole('button', { name: 'Enviar' }).click()
  const thread = page.getByRole('list', { name: 'Conversación con Vito' })
  const figure = thread.getByRole('figure', { name: 'Activaciones del mes' })
  await expect(figure).toBeVisible()
  await expect(figure.getByText('66')).toBeVisible()
  await expect(thread.getByText('```chart')).toHaveCount(0)
  await page.screenshot({ path: `test-results/vito-chart-${info.project.name}.png`, fullPage: true })
  await figure.getByRole('button', { name: 'Ver tabla' }).click()
  await expect(figure.getByRole('row', { name: /Diego 49/ })).toBeVisible()

  await thread.getByRole('button', { name: 'Me sirvió', exact: true }).click()
  await expect(thread.getByRole('button', { name: 'Me sirvió', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(thread.getByText('¡Gracias! Así Vito mejora.')).toBeVisible()
  await expect.poll(() => s.vitoRatings?.at(-1)).toEqual({ message: 2, value: 1 })
  await thread.getByRole('button', { name: 'Me sirvió', exact: true }).click()
  await expect.poll(() => s.vitoRatings?.at(-1)).toEqual({ message: 2, value: null })

  await expect(thread.getByRole('link', { name: 'Ver Reportes' })).toBeVisible()
  await thread.getByRole('link', { name: 'Ir a Revisión' }).click()
  await expect(page).toHaveURL(/\/s\/review/)
})
