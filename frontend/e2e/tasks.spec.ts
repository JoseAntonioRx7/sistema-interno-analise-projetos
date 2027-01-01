import { expect, test, type Page } from '@playwright/test'

import { ADMIN, choose, createProject, expectAccessible, login, MEMBER, pick } from './helpers'

const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const pressed = (page: Page, name: string) => page.getByRole('button', { name, pressed: true })

test('do quadro à conclusão do projeto, só com o teclado', async ({ page, browser }, info) => {
  const project = `Quadro ${info.project.name} ${info.repeatEachIndex}`
  const mobile = info.project.name === 'celular'
  await page.goto('/')
  await login(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await createProject(page, project)
  await choose(page, 'Iniciar com líder')
  await pick(page, 'Líder', 'Rui Demo')
  await page.getByRole('button', { name: 'Iniciar com líder' }).click()
  await expect(page.getByText('Projeto iniciado.')).toBeVisible()
  await page.getByRole('link', { name: 'Tarefas' }).click()
  await expect(page.getByText('Sem tarefas').first()).toBeVisible()
  await expectAccessible(page)
  const address = page.url()

  const leader = await (await browser.newContext(info.project.use)).newPage()
  const { keyboard } = leader
  await leader.goto(address)
  await login(leader, MEMBER)
  const create = leader.getByRole('button', { name: 'Nova tarefa' })
  await create.focus()
  await keyboard.press('Enter')
  // O foco começa no título; Enter envia o formulário.
  await expect(leader.getByLabel('Título')).toBeFocused()
  await keyboard.type('Revisar contrato')
  await expectAccessible(leader)
  await keyboard.press('Enter')
  await expect(leader.getByRole('dialog')).toBeHidden()

  // No celular, a aba abre em lista (UX-04).
  await expect(pressed(leader, mobile ? 'Lista' : 'Quadro')).toBeVisible()
  await expectAccessible(leader)
  await leader.getByRole('button', { name: 'Quadro' }).focus()
  await keyboard.press('Enter')
  const move = leader.getByRole('button', { name: 'Mover “Revisar contrato” para' })
  await expect(column(leader, 'A fazer').getByText('Revisar contrato')).toBeVisible()
  await move.focus()
  await keyboard.press('Enter')
  await expect(leader.getByRole('menuitem', { name: 'Em andamento' })).toBeFocused()
  await keyboard.press('Enter')
  await expect(column(leader, 'Em andamento').getByText('Revisar contrato')).toBeVisible()
  await expect(move).toBeFocused()
  await expectAccessible(leader)

  // Do botão de mover ao título, no mesmo cartão, e dele ao painel.
  await keyboard.press('Shift+Tab')
  await keyboard.press('Enter')
  const panel = leader.getByRole('dialog', { name: 'Revisar contrato' })
  await panel.getByLabel('Novo comentário').focus()
  await keyboard.type('Falta a assinatura.')
  await keyboard.press('Tab')
  await keyboard.press('Enter')
  await expect(panel.getByRole('listitem').filter({ hasText: 'Falta a assinatura.' })).toBeVisible()
  await expectAccessible(leader)
  await keyboard.press('Escape')
  await expect(leader.getByText('1 comentário')).toBeVisible()

  await choose(leader, 'Concluir projeto')
  await expect(leader.getByRole('dialog', { name: 'Ainda falta 1 tarefa' })).toBeVisible()
  await expectAccessible(leader)
  await leader.getByRole('button', { name: 'Ver tarefas' }).click()
  await move.focus()
  await keyboard.press('Enter')
  await expect(leader.getByRole('menuitem', { name: 'A fazer' })).toBeFocused()
  await keyboard.press('End')
  await expect(leader.getByRole('menuitem', { name: 'Concluída' })).toBeFocused()
  await keyboard.press('Enter')
  await expect(column(leader, 'Concluída').getByText('Revisar contrato')).toBeVisible()
  await leader.getByRole('button', { name: 'Concluir projeto' }).click()
  await leader.getByRole('dialog').getByRole('button', { name: 'Concluir projeto' }).click()
  await expect(leader.getByText('Projeto concluído.')).toBeVisible()
  await expect(move).toBeHidden()
  await expect(create).toBeHidden()

  await page.goto(`${address.replace('/tarefas', '')}/historico`)
  await expect(page.getByText('concluiu a tarefa “Revisar contrato”')).toBeVisible()
})

test('arrastar, assumir e acompanhar em Minhas atividades', async ({ page, browser }, info) => {
  const project = `Atividades ${info.project.name} ${info.repeatEachIndex}`
  const title = `Publicar ${info.project.name} ${info.repeatEachIndex}`
  await page.goto('/')
  await login(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await createProject(page, project)
  await choose(page, 'Iniciar com líder')
  await pick(page, 'Líder', 'Rui Demo')
  await page.getByRole('button', { name: 'Iniciar com líder' }).click()
  await expect(page.getByText('Projeto iniciado.')).toBeVisible()
  await page.getByRole('link', { name: 'Tarefas' }).click()
  await page.getByRole('button', { name: 'Nova tarefa' }).click()
  await page.getByLabel('Título').fill(title)
  await page.getByLabel('Prazo').fill('2020-01-31')
  await page.getByRole('button', { name: 'Criar tarefa' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  if (info.project.name !== 'celular') {
    // Passo a passo, porque o arraste só começa depois de alguns pixels.
    await column(page, 'A fazer').getByText(title).hover()
    await page.mouse.down()
    await column(page, 'Bloqueada').hover({ position: { x: 40, y: 150 } })
    await column(page, 'Bloqueada').hover({ position: { x: 60, y: 160 } })
    await page.mouse.up()
    await expect(column(page, 'Bloqueada').getByText(title)).toBeVisible()
    // Soltar não abre a tarefa.
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  const address = page.url()

  const leader = await (await browser.newContext(info.project.use)).newPage()
  await leader.goto(address)
  await login(leader, MEMBER)
  await leader.getByRole('button', { name: title, exact: true }).click()
  await leader.getByRole('button', { name: 'Assumir tarefa' }).click()
  await expect(leader.getByRole('button', { name: 'Assumir tarefa' })).toBeHidden()

  await leader.goto('/minhas-atividades')
  const task = leader.getByRole('listitem').filter({ hasText: title })
  await expect(leader.getByRole('heading', { name: 'Atrasadas' })).toBeVisible()
  await expect(task.getByRole('link', { name: project })).toBeVisible()
  await expectAccessible(leader)
  await task.getByRole('button', { name: `Mover “${title}” para` }).click()
  await leader.getByRole('menuitem', { name: 'Concluída' }).click()
  await expect(task).toBeHidden()
})
