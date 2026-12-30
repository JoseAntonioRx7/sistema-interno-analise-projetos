import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// Contas de backend/tests/fixtures/e2e.json, que só existem no banco de teste.
const PASSWORD = 'senha-dos-testes-e2e'
const ADMIN = 'admin@demo.local'

async function login(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

async function expectAccessible(page: Page) {
  // Espera as animações de entrada: no meio delas, o contraste medido é falso.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

test('convite, primeira entrada e desativação', async ({ page, browser }, info) => {
  const name = `Bia ${info.project.name}`
  const email = `bia.${info.project.name}@demo.local`

  await page.goto('/')
  await expectAccessible(page)
  await login(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Equipe' })).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Convidar pessoa' }).click()
  await page.getByLabel('Nome completo').fill(name)
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Criar convite' }).click()
  const link = await page.getByLabel('Link de acesso').inputValue()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(page.getByRole('row', { name: new RegExp(email) })).toContainText('Convite pendente')

  const guest = await (await browser.newContext()).newPage()
  await guest.goto(link)
  await guest.getByLabel('Nova senha').fill('minha-frase-bem-comprida')
  await expectAccessible(guest)
  await guest.getByRole('button', { name: 'Salvar e entrar' }).click()
  await expect(guest.getByRole('heading', { name: 'Minha conta' })).toBeVisible()
  await expectAccessible(guest)
  await guest.goto('/equipe')
  await expect(guest).toHaveURL(/minha-conta$/)

  await page.reload()
  await page.getByRole('button', { name: `Ações para ${name}` }).click()
  await page.getByRole('menuitem', { name: 'Desativar conta' }).click()
  await page.getByRole('button', { name: 'Desativar conta' }).click()
  await expect(page.getByText(`Conta de ${name} desativada.`)).toBeVisible()

  await guest.reload()
  await expect(guest.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  await login(guest, email, 'minha-frase-bem-comprida')
  await expect(guest.getByRole('alert')).toHaveText('E-mail ou senha incorretos.')
})

test('o login bloqueia depois de cinco erros', async ({ page }, info) => {
  await page.goto('/entrar')
  for (let attempt = 1; attempt <= 5; attempt++) {
    const response = page.waitForResponse('**/auth/login')
    await login(page, `alvo.${info.project.name}@demo.local`, 'errada')
    expect((await response).status()).toBe(attempt < 5 ? 400 : 429)
  }
  await expect(page.getByRole('alert')).toContainText('Aguarde 15 minutos')
})

test('sair encerra a sessão', async ({ page, isMobile }) => {
  await page.goto('/entrar')
  await login(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Equipe' })).toBeVisible()
  if (isMobile) await page.getByRole('button', { name: 'Abrir menu' }).click()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
  await page.goto('/equipe')
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
})
