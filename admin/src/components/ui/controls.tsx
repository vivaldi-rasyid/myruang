import { ChevronDown, CircleAlert } from 'lucide-react'
import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-center gap-1.5 text-xs text-occupied">
      <CircleAlert aria-hidden className="size-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string
  error?: string
  /** Sembunyikan label secara visual (tetap terbaca pembaca layar), mis. di toolbar. */
  hideLabel?: boolean
}

/** Select Figma: label, chevron, state Error/Disabled. */
export function Select({ label, error, hideLabel, className, children, ...rest }: SelectProps) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={cn('block text-sm font-medium text-text', hideLabel && 'sr-only')}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={cn(
            'h-11 w-full appearance-none rounded-md border bg-bg pl-3.5 pr-10 text-base text-text focus-visible:outline-2 focus-visible:outline-brand disabled:bg-bg-subtle disabled:text-text-muted',
            error ? 'border-occupied' : 'border-border',
            className,
          )}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" />
      </div>
      {error && <FieldError id={`${id}-err`}>{error}</FieldError>}
    </div>
  )
}

interface TextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: string
  error?: string
  hint?: ReactNode
}

export function Textarea({ label, error, hint, className, ...rest }: TextareaProps) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className={cn(
          'min-h-24 w-full rounded-md border bg-bg px-3.5 py-2.5 text-base text-text focus-visible:outline-2 focus-visible:outline-brand',
          error ? 'border-occupied' : 'border-border',
          className,
        )}
        {...rest}
      />
      {hint && !error && <p className="text-xs text-text-secondary">{hint}</p>}
      {error && <FieldError id={`${id}-err`}>{error}</FieldError>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-sm bg-border', className)} />
}

export function Pagination({
  page,
  totalPages,
  total,
  onPage,
  noun = "data",
}: {
  page: number
  totalPages: number
  total: number
  onPage: (p: number) => void
  noun?: string
}) {
  const btn = 'h-10 rounded-md border border-border bg-bg px-4 text-sm font-medium hover:bg-bg-subtle disabled:cursor-not-allowed disabled:text-text-muted disabled:hover:bg-bg'
  return (
    <nav aria-label="Paginasi" className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-secondary">
      <span>
        {total} {noun} · Halaman {page} dari {Math.max(totalPages, 1)}
      </span>
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Sebelumnya
        </button>
        <button type="button" className={btn} disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Berikutnya
        </button>
      </div>
    </nav>
  )
}

const PILL = {
  neutral: 'bg-bg-subtle text-text-secondary ring-1 ring-border',
  brand: 'bg-brand-subtle text-brand',
  success: 'bg-available-bg text-green-800',
  warning: 'bg-reserved-bg text-amber-900',
  danger: 'bg-occupied-bg text-red-800',
} as const

/** Pill Figma: label pendek berwarna; selalu berisi teks (opsional ikon) agar tidak hanya mengandalkan warna. */
export function Pill({ tone = 'neutral', icon, children }: { tone?: keyof typeof PILL; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', PILL[tone])}>
      {icon}
      {children}
    </span>
  )
}

/** Tab Figma (pola WAI-ARIA tablist, tanpa panel terpisah: isi berubah mengikuti tab terpilih). */
export function Tabs<T extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string
  value: T
  onChange: (v: T) => void
  items: { value: T; label: string; count?: number }[]
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-border">
      {items.map((t) => {
        const on = t.value === value
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.value)}
            className={cn(
              '-mb-px inline-flex h-11 items-center gap-2 border-b-2 px-4 text-sm font-semibold',
              on ? 'border-brand text-brand' : 'border-transparent text-text-secondary hover:text-text',
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-xs text-text-secondary ring-1 ring-border">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
