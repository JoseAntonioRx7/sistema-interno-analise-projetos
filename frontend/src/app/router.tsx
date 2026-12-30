import type { RouteObject } from 'react-router'

import { LoginPage } from '@/features/auth/LoginPage'
import { SetPasswordPage } from '@/features/auth/SetPasswordPage'
import { TeamPage } from '@/features/team/TeamPage'

import { Account, Home, PrivateArea, RequirePermission, Root } from './guards'
import { NotFoundPage } from './NotFoundPage'

export const routes: RouteObject[] = [
  {
    element: <Root />,
    children: [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/definir-senha', element: <SetPasswordPage /> },
      {
        element: <PrivateArea />,
        children: [
          { path: '/', element: <Home /> },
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
