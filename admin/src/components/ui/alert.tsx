import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

const tones = {
  error: { cls: 'border-occupied bg-occupied-bg', icon: CircleAlert, color: 'text-occupied', role: 'alert' as const },
  success: { cls: 'border-available bg-available-bg', icon: CircleCheck, color: 'text-available', role: 'status' as const },
  info: { cls: 'border-brand bg-brand-subtle', icon: Info, color: 'text-brand', role: 'status' as const },
}

/** Banner (Figma: banner error pada Login). Ikon + teks, tidak hanya warna. */
export function Alert({ tone = 'error', children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  const t = tones[tone]
  const Icon = t.icon
  return (
    <div role={t.role} className={cn('flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm text-text', t.cls, className)}>
      <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', t.color)} />
      <div>{children}</div>
    </div>
  )
}
