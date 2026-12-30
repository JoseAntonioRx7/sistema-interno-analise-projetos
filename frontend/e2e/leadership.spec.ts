import { expect, test, type Page } from '@playwright/test'

import { ADMIN, choose, expectAccessible, login, MEMBER, pick } from './helpers'

async function createProject(page: Page, name: string) {
  await page.goto('/projetos/novo')
  await page.getByLabel('Nome', { exact: true }).fill(name)
  await page.getByLabel('Objetivo').fill(`Objetivo de ${name}.`)
  await page.getByRole('button', { name: 'Criar projeto' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

test('assumir, perder a disputa e devolver', async ({ page, browser }, info) => {
  const first = `Disputa ${info.project.name} ${info.repeatEachIndex}`
  const second = `Reserva ${info.project.name} ${info.repeatEachIndex}`
  await page.goto('/')
  await login(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Projetos' })).toBeVisible()
  for (const name of [first, second]) {
    await createProject(page, name)
    await page.getByRole('button', { name: 'Publicar projeto' }).click()
    await expect(page.getByText('Projeto publicado.')).toBeVisible()
  }

  const member = await (await browser.newContext(info.project.use)).newPage()
  await member.goto('/projetos?disponiveis=1')
  await login(member, MEMBER)
  await expect(member.getByText(`Objetivo de ${first}.`)).toBeVisible()
  await expectAccessible(member)
  await member.getByRole('button', { name: `Assumir projeto ${first}` }).click()
  await expectAccessible(member)

  // O diálogo do integrante está aberto quando o administrador assume.
  await page.goto('/projetos?disponiveis=1')
  await page.getByRole('button', { name: `Assumir projeto ${first}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Assumir projeto' }).click()
  await expect(page.getByText(/Você assumiu o projeto/)).toBeVisible()

  await member.getByRole('dialog').getByRole('button', { name: 'Assumir projeto' }).click()
  await expect(member.getByText('Este projeto já foi assumido por Ana Demo.')).toBeVisible()
  await expectAccessible(member)
  await member.getByRole('dialog').getByRole('link', { name: second }).click()
  // Nome exato: na lista, o botão traz também o nome do projeto.
  await member.getByRole('button', { name: 'Assumir projeto', exact: true }).click()
  await member.getByRole('dialog').getByRole('button', { name: 'Assumir projeto' }).click()
  await expect(member.getByText('Em andamento', { exact: true })).toBeVisible()

  await choose(member, 'Devolver projeto')
  await member.getByLabel('Justificativa').fill('Sem tempo nesta semana.')
  await member.getByRole('button', { name: 'Devolver projeto' }).click()
  await expect(member.getByText('Projeto devolvido.')).toBeVisible()
  await expect(member.getByRole('button', { name: 'Assumir projeto', exact: true })).toBeVisible()
  await member.getByRole('link', { name: 'Histórico' }).click()
  await expect(member.getByText('Sem tempo nesta semana.')).toBeVisible()

  await choose(page, 'Trocar líder')
  await pick(page, 'Líder', 'Rui Demo')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Trocar líder' }).click()
  await expect(page.getByText('Líder trocado.')).toBeVisible()
  await page.getByRole('link', { name: 'Histórico' }).click()
  await expect(page.getByText('passou a liderança de Ana Demo para Rui Demo')).toBeVisible()
})

test('desativar quem lidera exige destino para os projetos', async ({ page, browser }, info) => {
  const name = `Lia ${info.project.name} ${info.repeatEachIndex}`
  const project = `Herança ${info.project.name} ${info.repeatEachIndex}`
  await page.goto('/equipe')
  await login(page, ADMIN)
  await page.getByRole('button', { name: 'Convidar pessoa' }).click()
  await page.getByLabel('Nome completo').fill(name)
  await page
    .getByLabel('E-mail', { exact: true })
    .fill(`lia.${info.project.name}.${info.repeatEachIndex}@demo.local`)
  await page.getByRole('button', { name: 'Criar convite' }).click()
  const guest = await (await browser.newContext()).newPage()
  await guest.goto(await page.getByLabel('Link de acesso').inputValue())
  await guest.getByLabel('Nova senha').fill('minha-frase-bem-comprida')
  await guest.getByRole('button', { name: 'Salvar e entrar' }).click()
  await expect(guest.getByRole('heading', { name: 'Projetos' })).toBeVisible()

  await createProject(page, project)
  await choose(page, 'Iniciar com líder')
  await pick(page, 'Líder', name)
  await page.getByRole('button', { name: 'Iniciar com líder' }).click()
  await expect(page.getByText('Projeto iniciado.')).toBeVisible()

  await page.goto('/equipe')
  await expect(page.getByRole('row', { name })).toContainText('1 projeto')
  await expectAccessible(page)
  await page.getByRole('button', { name: `Ações para ${name}` }).click()
  await page.getByRole('menuitem', { name: 'Desativar conta' }).click()
  await page.getByRole('button', { name: 'Desativar conta' }).click()
  await expect(page.getByText('Escolha o destino deste projeto.')).toBeVisible()
  await expectAccessible(page)
  await pick(page, project, 'Devolver para Disponíveis')
  await page.getByRole('button', { name: 'Desativar conta' }).click()
  await expect(page.getByText(`Conta de ${name} desativada.`)).toBeVisible()

  await page.goto('/projetos?disponiveis=1')
  await expect(page.getByRole('link', { name: project })).toBeVisible()
  await guest.reload()
  await expect(guest.getByRole('heading', { name: 'Entrar' })).toBeVisible()
})
