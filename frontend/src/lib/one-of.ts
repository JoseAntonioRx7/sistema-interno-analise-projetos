/** Aceita um valor vindo do endereço só se for uma das opções. */
export const oneOf = <T extends string>(options: Record<T, unknown>, value: string | null) =>
  value !== null && Object.hasOwn(options, value) ? (value as T) : undefined
