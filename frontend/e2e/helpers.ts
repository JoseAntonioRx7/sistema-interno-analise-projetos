import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

// Contas de backend/tests/fixtures/e2e.json, que só existem no banco de teste.
const PASSWORD = 'senha-dos-testes-e2e'
export const ADMIN = 'admin@demo.local'
export const MEMBER = 'rui@demo.local'

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

export async function expectAccessible(page: Page) {
  // Enquanto recarrega, o conteúdo anterior fica esmaecido de propósito.
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
  // Espera as animações: no meio delas, o contraste medido é falso. As canceladas também
  // terminam, como a de um menu que fechou.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)))
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

export async function choose(page: Page, action: string) {
  await page.getByRole('button', { name: 'Mais ações' }).click()
  await page.getByRole('menuitem', { name: action }).click()
}

/** Seleciona pelo começo do texto: o nome vem seguido da carga da pessoa, que varia. */
export async function pick(page: Page, label: string, name: string) {
  const field = page.getByLabel(label, { exact: true })
  const option = field.getByRole('option', { name })
  await field.selectOption((await option.getAttribute('value')) ?? '')
}

export async function createProject(page: Page, name: string) {
  await page.goto('/projetos/novo')
  await page.getByLabel('Nome', { exact: true }).fill(name)
  await page.getByLabel('Objetivo').fill(`Objetivo de ${name}.`)
  await page.getByRole('button', { name: 'Criar projeto' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}
