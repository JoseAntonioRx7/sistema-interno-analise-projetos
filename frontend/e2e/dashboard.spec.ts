import { expect, test } from '@playwright/test'

import { ADMIN, choose, expectAccessible, login } from './helpers'

test('do alerta no dashboard ao projeto, e de volta com o novo motivo', async ({ page }, info) => {
  const name = `Alerta ${info.project.name} ${info.repeatEachIndex}`
  await page.goto('/projetos/novo')
  await login(page, ADMIN)
  await page.getByLabel('Nome', { exact: true }).fill(name)
  await page.getByLabel('Objetivo').fill('Aparecer no dashboard.')
  await page.getByLabel('Prioridade').selectOption('critical')
  await page.getByRole('button', { name: 'Criar projeto' }).click()
  await page.getByRole('button', { name: 'Publicar projeto' }).click()
  await expect(page.getByText('Projeto publicado.')).toBeVisible()

  // Os outros testes criam projetos ao mesmo tempo; nenhum deles é crítico.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.getByLabel('Prioridade').selectOption('critical')
  await expect(page).toHaveURL(/prioridade=critical/)
  const alert = page
    .getByRole('region', { name: 'Atenção necessária' })
    .getByRole('listitem')
    .filter({ hasText: name })
  await expect(alert.getByText('Prioridade crítica e ainda sem líder.')).toBeVisible()
  await expectAccessible(page)
  await alert.getByRole('button', { name: `Assumir projeto ${name}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Assumir projeto' }).click()
  await expect(page.getByText(/Você assumiu o projeto/)).toBeVisible()

  await choose(page, 'Marcar como bloqueado')
  await page.getByLabel('O que está impedindo').fill('Falta o certificado.')
  await page.getByRole('button', { name: 'Marcar como bloqueado' }).click()
  await expect(page.getByText('Bloqueado', { exact: true })).toBeVisible()

  await page.goto('/?prioridade=critical')
  await expect(alert.getByText('Bloqueado hoje: Falta o certificado.')).toBeVisible()
  await expect(page.getByText('marcou o projeto como bloqueado').first()).toBeVisible()
  await page.getByText('Como os números são calculados').click()
  await expectAccessible(page)
  await page.getByRole('link', { name: /Bloqueados/ }).click()
  await expect(page).toHaveURL(/status=blocked/)
  await expect(page.getByRole('heading', { name: 'Projetos', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name })).toBeVisible()
  await expectAccessible(page)
})
