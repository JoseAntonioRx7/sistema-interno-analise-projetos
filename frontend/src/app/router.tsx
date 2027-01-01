import type { RouteObject } from 'react-router'

import { LoginPage } from '@/features/auth/LoginPage'
import { SetPasswordPage } from '@/features/auth/SetPasswordPage'
import { CategoriesPage } from '@/features/categories/CategoriesPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ConvertIdeaPage } from '@/features/ideas/ConvertIdeaPage'
import { IdeasPage } from '@/features/ideas/IdeasPage'
import { EditProjectPage, NewProjectPage } from '@/features/projects/ProjectFormPages'
import { ProjectHistory } from '@/features/projects/ProjectHistory'
import { ProjectOverview } from '@/features/projects/ProjectOverview'
import { ProjectPage } from '@/features/projects/ProjectPage'
import { ProjectsPage } from '@/features/projects/ProjectsPage'
import { MyTasksPage } from '@/features/tasks/MyTasksPage'
import { ProjectTasksTab } from '@/features/tasks/ProjectTasksTab'
import { TeamPage } from '@/features/team/TeamPage'

import { Account, PrivateArea, RequirePermission, Root } from './guards'
import { ErrorPage } from './ErrorPage'
import { NotFoundPage } from './NotFoundPage'

export const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/definir-senha', element: <SetPasswordPage /> },
      {
        element: <PrivateArea />,
        children: [
          { path: '/', element: <DashboardPage /> },
          { path: '/projetos', element: <ProjectsPage /> },
          {
            path: '/projetos/:projectId',
            element: <ProjectPage />,
            children: [
              { index: true, element: <ProjectOverview /> },
              { path: 'tarefas', element: <ProjectTasksTab /> },
              { path: 'historico', element: <ProjectHistory /> },
            ],
          },
          { path: '/projetos/:projectId/editar', element: <EditProjectPage /> },
          {
            element: <RequirePermission permission="projects.create" />,
            children: [{ path: '/projetos/novo', element: <NewProjectPage /> }],
          },
          {
            element: <RequirePermission permission="tasks.work" />,
            children: [{ path: '/minhas-atividades', element: <MyTasksPage /> }],
          },
          { path: '/ideias/:ideaId?', element: <IdeasPage /> },
          { path: '/ideias/:ideaId/converter', element: <ConvertIdeaPage /> },
          {
            element: <RequirePermission permission="categories.manage" />,
            children: [{ path: '/categorias', element: <CategoriesPage /> }],
          },
          { path: '/minha-conta', element: <Account /> },
          {
            element: <RequirePermission permission="team.view" />,
            children: [{ path: '/equipe', element: <TeamPage /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]
