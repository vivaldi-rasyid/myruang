import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden className={cn('size-5 animate-spin', className)} />
}

export function FullPageSpinner({ label = 'Memuat…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center gap-3 text-text-secondary">
      <Spinner className="text-brand" />
      <span>{label}</span>
    </div>
  )
}
