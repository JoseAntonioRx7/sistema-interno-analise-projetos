import { useInfiniteQuery } from '@tanstack/react-query'

import type { Schemas } from '@/lib/api/client'

export type Activity = Schemas['ActivityOutput']
type ActivityPage = Schemas['PaginatedActivityOutputList']

/** Histórico de um projeto, de uma tarefa ou de uma ideia, em páginas. */
export function useActivity(queryKey: unknown[], getPage: (page: number) => Promise<ActivityPage>) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => getPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
  })
}
export type ActivityQuery = ReturnType<typeof useActivity>
