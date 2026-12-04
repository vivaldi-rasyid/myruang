import { CircleAlert } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  /** Pesan galat; ditampilkan dengan ikon (tidak hanya warna). */
  error?: string
  hint?: ReactNode
  trailing?: ReactNode
}

/** Input Figma: label di atas, state Default/Focus/Error/Disabled. */
export function Field({ label, error, hint, trailing, className, ...rest }: FieldProps) {
  const id = useId()
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={cn(error && errId, hint && hintId) || undefined}
          className={cn(
            'h-11 w-full rounded-md border bg-bg px-3.5 text-base text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-brand disabled:bg-bg-subtle disabled:text-text-muted',
            error ? 'border-occupied pr-10' : 'border-border',
            trailing && 'pr-11',
            className,
          )}
          {...rest}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-text-secondary">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="flex items-center gap-1.5 text-xs text-occupied">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
