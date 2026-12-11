import { expect, test } from '@playwright/test'
import { atFakeToday, installFakeSupabase, type FakeState } from './support/fake-supabase'

const supervisor = [{ id: 'm1', company_id: 'c1', roles: ['supervisor'], status: 'active', starts_on: '2026-10-01', company: { name: 'Panda', kind: 'distributor' } }]
const state = (): FakeState => ({ workday: null, visits: [], uploads: [], memberships: supervisor })

test.beforeEach(({ page }) => atFakeToday(page))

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
  await expect(page.getByText('Hola, Agustín. Soy Vito.')).toBeVisible()
  await page.screenshot({ path: `test-results/vito-hello-${info.project.name}.png`, fullPage: true })

  // A suggestion asks for you.
  await page.getByRole('button', { name: '¿Cómo viene el equipo hoy?' }).click()
  const thread = page.getByRole('list', { name: 'Conversación con Vito' })
  await expect(thread.getByRole('table')).toBeVisible()
  await expect(thread.getByRole('cell', { name: 'Diego' })).toBeVisible()
  await expect(thread.getByText('1', { exact: true })).toHaveCount(1)
  expect(s.vitoAsked?.[0]).toMatchObject({ company: 'c1', conversation: null, message: '¿Cómo viene el equipo hoy?' })
  await expect(page).toHaveURL(/\/s\/vito\?c=/)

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
  await page.getByRole('button', { name: 'Nueva conversación' }).first().click()
  await expect(page.getByText('Hola, Agustín. Soy Vito.')).toBeVisible()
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

test('Vito is one tap away; its links open screens of Visitario, never other sites', async ({ page }, info) => {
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
