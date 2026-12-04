import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/cn'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Lebar maksimum (px) sesuai Figma: 640 form, 480 konfirmasi. */
  width?: number
  /** `false` = Esc/klik latar tidak menutup (mis. saat menyimpan). */
  dismissible?: boolean
}

/** Modal Figma: judul + tombol tutup, isi, footer aksi. Fokus terjebak di dalam, Esc menutup. */
export function Modal({ title, onClose, children, footer, width = 640, dismissible = true }: ModalProps) {
  const titleId = useId()
  const box = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = box.current
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? el)?.focus()
    return () => prev?.focus?.()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation()
        onCloseRef.current()
      }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (items.length === 0) return
      const a = items[0]
      const z = items[items.length - 1]
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        z.focus()
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault()
        a.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dismissible])

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div aria-hidden className="absolute inset-0 bg-overlay" onClick={dismissible ? onClose : undefined} />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{ maxWidth: width }}
        className="relative flex max-h-[92vh] w-full flex-col rounded-lg bg-bg shadow-lg"
      >
        <div className="flex items-center gap-3 border-b border-border px-6 py-4">
          <h2 id={titleId} className="flex-1 font-heading text-lg font-bold">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            disabled={!dismissible}
            className="grid size-10 place-items-center rounded-md text-text-secondary hover:bg-bg-subtle disabled:opacity-50"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className={cn('flex flex-wrap justify-end gap-3 border-t border-border px-6 py-4')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
