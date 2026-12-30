import { ChevronDown } from 'lucide-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'

export const CONTROL =
  'min-h-11 w-full rounded-md border border-control bg-surface px-3 text-base aria-invalid:border-danger disabled:bg-canvas disabled:text-ink-muted'

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return (
    <div className={`relative ${className}`}>
      <select className={`${CONTROL} appearance-none pr-10`} {...props} />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
      />
    </div>
  )
}

type FieldProps = { label: string; hint?: string; error?: string }
type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }

/** Rótulo, dica e erro ligados ao controle, para quem vê e para quem ouve a tela. */
function Field({
  label,
  hint,
  error,
  children,
}: FieldProps & { children: (control: ControlProps) => ReactNode }) {
  const id = useId()
  const description = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': description || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

type TextFieldProps = Omit<ComponentProps<'input'>, 'id'> & FieldProps

export function TextField({ label, hint, error, type, ...props }: TextFieldProps) {
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'

  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <div className="relative">
          <input
            type={isPassword && visible ? 'text' : type}
            className={`${CONTROL} ${isPassword ? 'pr-22' : ''}`}
            {...control}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setVisible((current) => !current)}
              aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute inset-y-0 right-0 rounded-md px-3 text-sm font-medium text-accent"
            >
              {visible ? 'Ocultar' : 'Mostrar'}
            </button>
          )}
        </div>
      )}
    </Field>
  )
}

export function TextAreaField({
  label,
  hint,
  error,
  rows = 3,
  ...props
}: Omit<ComponentProps<'textarea'>, 'id'> & FieldProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <textarea rows={rows} className={`${CONTROL} block py-2.5`} {...control} {...props} />
      )}
    </Field>
  )
}

export function SelectField({
  label,
  hint,
  error,
  ...props
}: Omit<ComponentProps<'select'>, 'id' | 'className'> & FieldProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <Select {...control} {...props} />}
    </Field>
  )
}
