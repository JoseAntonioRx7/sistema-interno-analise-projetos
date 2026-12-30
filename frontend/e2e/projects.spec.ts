import { expect, test, type Page } from '@playwright/test'

import { ADMIN, expectAccessible, login } from './helpers'

async function choose(page: Page, action: string) {
  await page.getByRole('button', { name: 'Mais ações' }).click()
  await page.getByRole('menuitem', { name: action }).click()
}

test('projeto do cadastro à conclusão, com histórico', async ({ page }, info) => {
  const suffix = info.project.name
  const name = `Migração ${suffix}`

  await page.goto('/categorias')
  await login(page, ADMIN)
  await page.getByRole('button', { name: 'Nova categoria' }).click()
  await page.getByLabel('Nome', { exact: true }).fill(`Infra ${suffix}`)
  await page.getByRole('button', { name: 'Salvar categoria' }).click()
  await expect(page.getByText(`Categoria Infra ${suffix} salva.`)).toBeVisible()
  await expectAccessible(page)

  await page.goto('/projetos')
  await page.getByRole('button', { name: 'Novo projeto' }).click()
  await page.getByLabel('Nome', { exact: true }).fill(name)
  await page.getByLabel('Objetivo').fill('Trocar o servidor sem parar o atendimento.')
  await page.getByLabel('Categoria').selectOption({ label: `Infra ${suffix}` })
  await page.getByLabel('Prazo').fill('2020-01-31')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Criar projeto' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await expect(page.getByText('Em planejamento')).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Publicar projeto' }).click()
  await expect(page.getByText('Projeto publicado.')).toBeVisible()
  await choose(page, 'Voltar para planejamento')
  await expect(page.getByText('Projeto de volta ao planejamento.')).toBeVisible()

  await choose(page, 'Iniciar com líder')
  await page.getByLabel('Líder', { exact: true }).selectOption({ label: 'Ana Demo' })
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Iniciar com líder' }).click()
  await expect(page.getByText('Projeto iniciado.')).toBeVisible()

  await page.getByRole('button', { name: 'Adicionar link' }).click()
  await page.getByLabel('Título').fill('Inventário')
  await page.getByLabel('Endereço').fill('javascript:alert(1)')
  await page.getByRole('dialog').getByRole('button', { name: 'Adicionar link' }).click()
  await expect(page.getByText(/começando com http/)).toBeVisible()
  await page.getByLabel('Endereço').fill('https://exemplo.local/inventario')
  await page.getByRole('dialog').getByRole('button', { name: 'Adicionar link' }).click()
  await expect(page.getByRole('link', { name: /Inventário/ })).toBeVisible()

  await choose(page, 'Marcar como bloqueado')
  await page.getByLabel('O que está impedindo').fill('Fornecedor sem resposta.')
  await page.getByRole('button', { name: 'Marcar como bloqueado' }).click()
  await expect(page.getByText('Fornecedor sem resposta.')).toBeVisible()
  await expectAccessible(page)

  await page.goto('/projetos')
  await page.getByLabel('Buscar projeto ou líder').fill(`migracao ${suffix}`)
  await page.getByLabel('Só atrasados').check()
  await expect(page.getByRole('row')).toHaveCount(2)
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('de atraso')
  await expectAccessible(page)
  await page.reload()
  await expect(page.getByLabel('Buscar projeto ou líder')).toHaveValue(`migracao ${suffix}`)
  await page.getByRole('link', { name }).click()

  await page.getByRole('button', { name: 'Retomar projeto' }).click()
  await choose(page, 'Concluir projeto')
  await page.getByRole('button', { name: 'Concluir projeto' }).click()
  await expect(page.getByText('Projeto concluído.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Adicionar link' })).toBeHidden()

  await page.getByRole('link', { name: 'Histórico' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Ana Demo' })).toHaveText([
    /concluiu o projeto/,
    /retomou o projeto/,
    /marcou o projeto como bloqueado.*Fornecedor sem resposta/s,
    /adicionou o link “Inventário”/,
    /iniciou o projeto com Ana Demo na liderança/,
    /voltou o projeto para planejamento/,
    /publicou o projeto/,
    /criou o projeto/,
  ])
  await expectAccessible(page)
})

test('quem edita sobre dados antigos é avisado', async ({ page, context }, info) => {
  await page.goto('/projetos/novo')
  await login(page, ADMIN)
  await page.getByLabel('Nome', { exact: true }).fill(`Conflito ${info.project.name}`)
  await page.getByLabel('Objetivo').fill('Testar edição simultânea.')
  await page.getByRole('button', { name: 'Criar projeto' }).click()
  await choose(page, 'Editar dados e prazos')
  await expect(page.getByLabel('Objetivo')).toHaveValue('Testar edição simultânea.')

  const other = await context.newPage()
  await other.goto(page.url())
  await other.getByLabel('Objetivo').fill('Versão da outra janela.')
  await other.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(other.getByText('Versão da outra janela.')).toBeVisible()

  await page.getByLabel('Objetivo').fill('Minha versão.')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByRole('alert')).toContainText('Outra pessoa alterou este projeto')
  await expect(page.getByLabel('Objetivo')).toHaveValue('Minha versão.')
})
