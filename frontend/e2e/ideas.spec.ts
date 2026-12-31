import { expect, test } from '@playwright/test'

import { ADMIN, expectAccessible, login, MEMBER } from './helpers'

test('da ideia de um colaborador ao projeto', async ({ page, browser }, info) => {
  const title = `Agenda ${info.project.name} ${info.repeatEachIndex}`
  const mobile = info.project.name === 'celular'
  await page.goto('/ideias')
  await login(page, MEMBER)
  await page.getByRole('button', { name: 'Nova ideia' }).click()
  await page.getByLabel('Nome', { exact: true }).fill(title)
  await page.getByLabel('Descrição').fill('Uma agenda única para as visitas.')
  await page.getByLabel('Problema identificado').fill('Duas pessoas vão ao mesmo cliente.')
  await page.getByRole('button', { name: 'Adicionar solução, benefícios e categoria' }).click()
  await expect(page.getByLabel('Solução proposta (opcional)')).toBeFocused()
  await page.getByLabel('Solução proposta (opcional)').fill('Agenda por região.')
  await page.getByLabel('Benefícios esperados (opcional)').fill('Menos remarcações.')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Registrar ideia' }).click()
  await expect(page.getByText('Ideia registrada.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar ideia' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Avaliar ideia' })).toHaveCount(0)
  await expectAccessible(page)
  const address = page.url()

  // Em telas menores, a lista e a ideia aparecem uma de cada vez.
  const inList = page.getByRole('link', { name: title })
  await expect(inList).toBeVisible({ visible: !mobile })
  if (mobile) await page.getByRole('link', { name: 'Voltar para ideias' }).click()
  await page.getByLabel('Buscar ideia ou autor').fill(title)
  await expect(page).toHaveURL(/busca=/)
  await expect(inList).toBeVisible()
  await expectAccessible(page)

  const admin = await (await browser.newContext(info.project.use)).newPage()
  await admin.goto(address)
  await login(admin, ADMIN)
  await admin.getByRole('button', { name: 'Avaliar ideia' }).click()
  await expect(admin.getByText('Ideia em avaliação.')).toBeVisible()
  await admin.getByLabel('Novo comentário').fill('Cobre as três regiões?')
  await admin.getByRole('button', { name: 'Comentar' }).click()
  await expect(admin.getByText('Cobre as três regiões?')).toBeVisible()
  await expectAccessible(admin)

  await admin.getByRole('button', { name: 'Rejeitar ideia' }).click()
  await admin.getByLabel('Justificativa').fill('Falta estimar o esforço.')
  await expectAccessible(admin)
  await admin.getByRole('dialog').getByRole('button', { name: 'Rejeitar ideia' }).click()
  await expect(admin.getByText('Falta estimar o esforço.')).toBeVisible()
  await expectAccessible(admin)

  await admin.getByRole('button', { name: 'Avaliar novamente' }).click()
  await admin.getByLabel('Potencial').selectOption('Alto')
  await admin.getByRole('button', { name: 'Aprovar ideia' }).click()
  await expect(admin.getByText('Ideia aprovada.')).toBeVisible()
  await admin.getByRole('button', { name: 'Ver histórico da ideia' }).click()
  await expect(admin.getByText(`rejeitou a ideia “${title}”`)).toBeVisible()
  await expectAccessible(admin)

  await admin.getByRole('button', { name: 'Converter em projeto' }).click()
  await expect(admin.getByLabel('Objetivo')).toHaveValue('Menos remarcações.')
  await expect(admin.getByLabel('Descrição (opcional)')).toHaveValue(
    'Uma agenda única para as visitas.\n\nAgenda por região.',
  )
  await expectAccessible(admin)
  await admin.getByRole('button', { name: 'Criar projeto' }).click()
  await expect(admin.getByText('Projeto criado a partir da ideia.')).toBeVisible()
  await expectAccessible(admin)

  // O vínculo aparece nos dois sentidos, e a ideia fica só para consulta.
  await admin.getByRole('main').getByRole('link', { name: title }).click()
  await expect(admin.getByText('Convertida em projeto').last()).toBeVisible()
  await expect(admin.getByText('Virou o projeto')).toBeVisible()
  await expect(admin.getByRole('button', { name: 'Editar ideia' })).toHaveCount(0)
  await expect(admin.getByLabel('Novo comentário')).toHaveCount(0)
  await expectAccessible(admin)
})
