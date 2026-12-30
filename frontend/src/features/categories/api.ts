import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap, type Schemas } from '@/lib/api/client'

export type Category = Schemas['CategoryOutput']

const CATEGORIES = ['categories']

export function useCategories() {
  return useQuery({
    queryKey: CATEGORIES,
    queryFn: () => unwrap(api.GET('/api/v1/categories')),
  })
}

/** Cria quando não há `id`; altera quando há. */
export function useSaveCategory() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name, is_active }: Omit<Category, 'id'> & { id?: number }) =>
      id === undefined
        ? unwrap(api.POST('/api/v1/categories', { body: { name } }))
        : unwrap(
            api.PUT('/api/v1/categories/{category_id}', {
              params: { path: { category_id: id } },
              body: { name, is_active },
            }),
          ),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: CATEGORIES }),
        client.invalidateQueries({ queryKey: ['projects'] }), // mostram o nome da categoria
      ]),
  })
}
