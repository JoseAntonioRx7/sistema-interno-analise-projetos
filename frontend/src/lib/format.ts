const dateTime = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}

const date = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** "2027-01-31" vira "31 jan. 2027". Lido em UTC para não virar o dia anterior no Brasil. */
export function formatDate(day: string): string {
  return date.format(new Date(`${day}T00:00:00Z`)).replaceAll(' de ', ' ')
}

// Este idioma escreve a data como a API: 2027-01-31.
const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })

/** O dia de um instante, como "31 dez. 2026", no calendário do Brasil. */
export const formatDay = (iso: string) => formatDate(isoDay.format(new Date(iso)))

/** Hoje, mais ou menos alguns dias, no calendário do Brasil. */
export function dayFromToday(days: number): string {
  const day = new Date(`${isoDay.format(new Date())}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** Compara textos ignorando acentos e maiúsculas. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

/** "há 25 min", "há 3 h" e, depois de um dia, a data. */
export function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  return minutes < 24 * 60 ? `há ${Math.floor(minutes / 60)} h` : formatDay(iso)
}
