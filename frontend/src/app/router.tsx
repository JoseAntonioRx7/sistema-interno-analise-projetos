import { createBrowserRouter } from 'react-router'

import { SystemStatusPage } from '@/features/system-status/SystemStatusPage'

import { NotFoundPage } from './NotFoundPage'

export const router = createBrowserRouter([
  { path: '/', element: <SystemStatusPage /> },
  { path: '*', element: <NotFoundPage /> },
])
