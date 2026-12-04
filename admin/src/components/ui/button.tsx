import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'
import { Spinner } from './spinner'

/** Tombol Figma: Primary / Secondary / Ghost / Danger; state Disabled & Loading. */
export const buttonVariants = cva(
  'inline-flex h-11 items-center justify-center gap-2 rounded-md px-6 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-bg-subtle disabled:text-text-muted',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-white hover:bg-brand-hover',
        // Sinkron Figma (Unit 8.2): isi brand-subtle tanpa garis; pressed/hover = border default.
        secondary: 'bg-brand-subtle text-brand hover:bg-border',
        ghost: 'bg-transparent text-brand hover:bg-brand-subtle',
        // Revisi warna: brand kini merah, maka Danger dibedakan dari Primary (solid):
        // outline merah tua di atas latar putih; pemakai wajib menyertakan ikon (mis. Trash2).
        danger: 'border-2 border-red-800 bg-bg text-red-800 hover:bg-occupied-bg',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary' },
  },
)

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean
}

export function Button({ className, variant, block, loading, disabled, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, block }), loading && 'disabled:bg-brand disabled:text-white', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  )
}
