import type { ReactNode } from 'react'

const TONES = {
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
  info: 'bg-info-soft text-info',
}

export function Message({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <p
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`rounded-md px-4 py-3 text-sm font-medium ${TONES[tone]}`}
    >
      {children}
    </p>
  )
}
