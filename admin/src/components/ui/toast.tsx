import { CircleAlert, CircleCheck } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'success' | 'error'
interface Toast {
  id: number
  tone: Tone
  text: string
}
interface ToastApi {
  success: (text: string) => void
  error: (text: string) => void
}

const Ctx = createContext<ToastApi | null>(null)

export function useToast(): ToastApi {
  const c = useContext(Ctx)
  if (!c) throw new Error('useToast harus di dalam <ToastProvider>')
  return c
}

/** Toast kanan bawah (Figma "Rooms / Sukses"); live region, hilang otomatis 5 dtk. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const seq = useRef(0)

  const push = useCallback((tone: Tone, text: string) => {
    const id = ++seq.current
    setItems((l) => [...l, { id, tone, text }])
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 5000)
  }, [])

  const api = useMemo<ToastApi>(() => ({ success: (t) => push('success', t), error: (t) => push('error', t) }), [push])

  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {items.map((t) => {
          const Icon = t.tone === 'success' ? CircleCheck : CircleAlert
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex items-start gap-2.5 rounded-md border bg-bg px-3.5 py-3 text-sm shadow-md',
                t.tone === 'success' ? 'border-available' : 'border-occupied',
              )}
            >
              <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', t.tone === 'success' ? 'text-available' : 'text-occupied')} />
              <span>{t.text}</span>
            </div>
          )
        })}
      </div>
    </Ctx.Provider>
  )
}
