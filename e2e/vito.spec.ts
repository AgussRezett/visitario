import { expect, test, type Page } from '@playwright/test'
import { atFakeToday, installFakeSupabase, type FakeState } from './support/fake-supabase'
import { pick } from './support/select'

const supervisor = [{ id: 'm1', company_id: 'c1', roles: ['supervisor'], status: 'active', starts_on: '2026-10-01', company: { name: 'Panda', kind: 'distributor' } }]
const state = (): FakeState => ({ workday: null, visits: [], uploads: [], memberships: supervisor })

test.beforeEach(({ page }) => atFakeToday(page))

const HELLO = /^(Buen día|Buenas tardes|Buenas noches), Agustín$/

async function askVito(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Preguntale a Vito' }).fill(text)
  await page.getByRole('button', { name: 'Enviar' }).click()
}

test('a supervisor asks Vito, sees it at work, and gets the answer; the conversation stays', async ({ page }, info) => {
  const s: FakeState = {
    ...state(),
    vitoAnswers: [
      'El equipo viene bien hoy:\n\n| Activador | Visitados |\n|---|---:|\n| **Diego** | 2 de 7 |\n| Lucía | 5 de 6 |\n\n- Lucía tiene **1** para corregir.',
      'Sí: mañana Diego tiene 7 locales.',
    ],
  }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/vito')
  // A new chat: a greeting by the hour and the box, nothing else (no header, no tips, no shortcuts).
  await expect(page.getByRole('heading', { level: 1, name: HELLO })).toBeVisible()
  await expect(page.getByText('¿Qué querés saber hoy de Panda?')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Cómo usarlo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Conversaciones' })).toHaveCount(0)
  await page.screenshot({ path: `test-results/vito-hello-${info.project.name}.png`, fullPage: true })
  await askVito(page, '¿Cómo viene el equipo hoy?')
  const thread = page.getByRole('list', { name: 'Conversación con Vito' })
  await expect(thread.getByRole('table')).toBeVisible()
  await expect(thread.getByRole('cell', { name: 'Diego' })).toBeVisible()
  await expect(thread.getByText('1', { exact: true })).toHaveCount(1)
  expect(s.vitoAsked?.[0]).toMatchObject({ company: 'c1', conversation: null, message: '¿Cómo viene el equipo hoy?' })
  await expect(page).toHaveURL(/\/s\/vito\?c=/)
  // The answer has no face of its own: under it, what Vito looked at and a copy button.
  await expect(thread.getByText('Revisó el día del equipo')).toBeVisible()
  await expect(thread.getByRole('button', { name: 'Copiar la respuesta' })).toBeVisible()

  // The next question goes in the same conversation; Enter sends.
  const box = page.getByRole('textbox', { name: 'Preguntale a Vito' })
  await box.fill('¿Y mañana?')
  await box.press('Enter')
  await expect(thread.getByText('Sí: mañana Diego tiene 7 locales.')).toBeVisible()
  expect(s.vitoAsked?.[1]).toMatchObject({ conversation: s.vitoAsked?.[1]?.conversation })
  expect(s.vitoAsked?.[1]?.conversation).toBeTruthy()
  await expect(box).toHaveValue('')
  await page.screenshot({ path: `test-results/vito-chat-${info.project.name}.png`, fullPage: true })

  // A new conversation starts empty; the old one is in the list.
  await page.getByRole('button', { name: 'Nueva conversación' }).filter({ visible: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: HELLO })).toBeVisible()
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Conversaciones' }).click()
  await page.getByRole('navigation', { name: 'Conversaciones con Vito' }).filter({ visible: true }).getByRole('button', { name: /^¿Cómo viene el equipo hoy\?/ }).click()
  await expect(thread.getByText('Sí: mañana Diego tiene 7 locales.')).toBeVisible()
})

test('what Vito quotes is text, never markup', async ({ page }) => {
  const s: FakeState = { ...state(), vitoAnswers: ['El local se llama <img src=x onerror="window.__hacked=1">, raro.'] }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/vito')
  await page.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Cómo se llama?')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await expect(page.getByText('<img src=x onerror="window.__hacked=1">', { exact: false })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __hacked?: number }).__hacked)).toBeUndefined()
})

test('on a phone Vito is one tap away in its page; its links open screens of Visitario, never other sites', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'On a computer the button opens the side panel (vito-panel.spec)')
  const s: FakeState = {
    ...state(),
    people: [{ id: 'p2', first_name: 'Lucía', last_name: 'Gómez' }],
    vitoAnswers: ['Lucía terminó 5 de 6. [Ver la jornada de Lucía](/s/today/p2) · [otro sitio](https://evil.example)'],
  }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/today')
  await page.getByRole('link', { name: 'Preguntale a Vito' }).click()
  await expect(page).toHaveURL(/\/s\/vito$/)
  // In the chat itself there is no floating button.
  await expect(page.getByRole('link', { name: 'Preguntale a Vito' })).toHaveCount(0)

  await page.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Cómo le fue a Lucía?')
  await page.getByRole('button', { name: 'Enviar' }).click()
  const thread = page.getByRole('list', { name: 'Conversación con Vito' })
  await expect(thread.getByText('otro sitio')).toBeVisible()
  await expect(thread.getByRole('link')).toHaveCount(1)
  await page.screenshot({ path: `test-results/vito-link-${info.project.name}.png`, fullPage: true })
  await thread.getByRole('link', { name: 'Ver la jornada de Lucía' }).click()
  await expect(page).toHaveURL(/\/s\/today\/p2$/)
})

test('from an activador’s day, the question comes written: the supervisor sends or changes it', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'On a computer it opens in the side panel (vito-panel.spec)')
  const s: FakeState = { ...state(), people: [{ id: 'p2', first_name: 'Lucía', last_name: 'Gómez' }], vitoAnswers: ['Va bien.'] }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/today/p2')
  await page.getByRole('main').getByRole('link', { name: 'Preguntale a Vito' }).click()
  const box = page.getByRole('textbox', { name: 'Preguntale a Vito' })
  await expect(box).toHaveValue(/^¿Cómo viene la jornada de Lucía Gómez del \d+\/\d+\?$/)
  await expect(box).toBeFocused()
  expect(s.vitoAsked ?? []).toHaveLength(0)
  await page.screenshot({ path: `test-results/vito-prefill-${info.project.name}.png` })
  await box.press('Enter')
  await expect(page.getByText('Va bien.')).toBeVisible()
  await expect(page).not.toHaveURL(/q=/)
})

test('a question with no answer is retried in place; the last one can be edited; a conversation is deleted', async ({ page }, info) => {
  const s: FakeState = { ...state(), vitoAnswers: ['ERROR', 'Hoy van 12 de 20.', 'Ayer cerraron 18 de 20.'] }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/vito')
  // A new chat: nothing to start over, no empty history to open.
  await expect(page.getByRole('button', { name: 'Nueva conversación' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Conversaciones' })).toHaveCount(0)

  await page.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Cómo viene el equipo?')
  await page.getByRole('button', { name: 'Enviar' }).click()
  const thread = page.getByRole('list', { name: 'Conversación con Vito' })
  await expect(thread.getByRole('alert')).toContainText('Vito no pudo responder')
  await page.screenshot({ path: `test-results/vito-failed-${info.project.name}.png` })
  await thread.getByRole('button', { name: 'Reintentar' }).click()
  await expect(thread.getByText('Hoy van 12 de 20.')).toBeVisible()
  await expect(thread.getByRole('alert')).toHaveCount(0)
  // Retried in place: the question once, not twice.
  await expect(thread.getByText('¿Cómo viene el equipo?')).toHaveCount(1)
  expect(s.vitoAsked?.[1]).toMatchObject({ replace: 1 })

  await thread.getByRole('button', { name: 'Editar la pregunta' }).click()
  const edit = thread.getByRole('textbox', { name: 'Editar la pregunta' })
  await edit.fill('¿Y ayer?')
  await edit.press('Enter')
  await expect(thread.getByText('Ayer cerraron 18 de 20.')).toBeVisible()
  await expect(thread.getByText('Hoy van 12 de 20.')).toHaveCount(0)
  await expect(thread.getByText('¿Cómo viene el equipo?')).toHaveCount(0)
  await page.screenshot({ path: `test-results/vito-edited-${info.project.name}.png` })

  await page.getByRole('button', { name: 'Borrar esta conversación' }).click()
  await page.getByRole('button', { name: 'Borrar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: HELLO })).toBeVisible()
  expect(s.vitoChats?.[0]?.deleted_at).toBeTruthy()
})

test('the use shows as a small ring in percent; a tap tells the day, the month and when they renew; used up, the box closes', async ({ page }, info) => {
  const s: FakeState = { ...state(), vitoAnswers: ['Listo.'] }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/vito')
  const ring = page.getByRole('button', { name: /^Uso de Vito: 8 % usado/ })
  await expect(ring).toBeVisible()
  await ring.click()
  const detail = page.getByRole('dialog', { name: 'Uso de Vito' })
  await expect(detail.getByText('Tu día', { exact: true })).toBeVisible()
  await expect(detail.getByText('Te queda 92 %. Se renueva mañana a las 00:00.')).toBeVisible()
  await expect(detail.getByText(/^Te queda 94 %\. Se renueva el 1 de/)).toBeVisible()
  await page.screenshot({ path: `test-results/vito-usage-${info.project.name}.png` })
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)

  s.vitoQuota = { month_used: 121, month_limit: 2000, my_today: 40, my_daily_limit: 40 }
  await askVito(page, '¿Cómo viene el equipo hoy?')
  await expect(page.getByRole('button', { name: /^Uso de Vito: 100 % usado/ })).toBeVisible()
  await page.getByRole('button', { name: /^Uso de Vito/ }).click()
  await expect(page.getByText('Llegaste al uso de hoy. Se renueva mañana a las 00:00.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Preguntale a Vito' }).fill('¿Y mañana?')
  await expect(page.getByRole('button', { name: 'Enviar' })).toBeDisabled()
})

test('a wide table fits a phone: whole words, it scrolls sideways', async ({ page }, info) => {
  const head = '| Activador | Locales | Visitados | En curso | Sin visitar | Aprobados | Último lugar | Última actividad |'
  const row = '| Agustín Rezett | 9 | 4 | 1 | 5 | 4 | Av. Rivadavia 2370 | 14:06 |'
  const s: FakeState = { ...state(), vitoAnswers: [`El equipo hoy:\n\n${head}\n|---|---|---|---|---|---|---|---|\n${row}\n${row}`] }
  await installFakeSupabase(page, s, 'supervisor')
  await page.goto('/s/vito')
  await askVito(page, '¿Cómo viene el equipo hoy?')
  const table = page.getByRole('region', { name: 'Tabla (se puede desplazar)' })
  await expect(table).toBeVisible()
  // Headers and names in one line each, never a letter per line.
  for (const name of ['Activador', 'Última actividad']) {
    expect((await table.getByRole('columnheader', { name }).boundingBox())?.height).toBeLessThan(48)
  }
  expect((await table.getByRole('cell', { name: '9', exact: true }).first().boundingBox())?.height).toBeLessThan(80)
  if (info.project.name === 'mobile') expect(await table.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await page.screenshot({ path: `test-results/vito-table-${info.project.name}.png` })
})

test('the admin sees Vito’s month, its estimated cost and who asked, and sets the questions per person', async ({ page }) => {
  const admin = [{ ...supervisor[0], roles: ['admin'] }]
  const s: FakeState = {
    ...state(), memberships: admin,
    company: { id: 'c1', name: 'Panda', kind: 'distributor', geocoding_scope: 'caba', show_whatsapp: true, photo_retention_months: 12, logo_version: null, shift_start: '09:00:00', shift_end: '14:00:00', ai_daily_per_person: 30, assistant_daily_per_person: 40 },
  }
  await installFakeSupabase(page, s, 'admin')
  await page.goto('/s/company')
  const vito = page.getByRole('region', { name: 'Vito', exact: true })
  await expect(vito.getByText('de 2000 preguntas este mes')).toBeVisible()
  await expect(vito.getByRole('progressbar', { name: 'Preguntas a Vito este mes' })).toHaveAttribute('aria-valuenow', '120')
  await expect(vito.getByText(/Costo estimado del mes/)).toBeVisible()
  await expect(vito.getByText('12 este mes · 3 hoy')).toBeVisible()
  await pick(vito.getByLabel('Preguntas por persona, por día'), '20 preguntas')
  await expect.poll(() => s.company?.assistant_daily_per_person).toBe(20)
})
