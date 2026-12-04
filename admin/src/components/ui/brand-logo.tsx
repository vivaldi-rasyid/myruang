import markUrl from '@/assets/myruang-mark.svg'
import { cn } from '@/lib/cn'

interface BrandLogoProps {
  /** Tinggi simbol (px). */
  size?: number
  /** `onBrand` = di atas latar merah: simbol dalam kotak putih, teks putih. */
  tone?: 'default' | 'onBrand'
  className?: string
}

/** Logo MyRuang (simbol rumah + pintu + pin; wordmark dari font brand agar tetap tajam & dapat diterjemahkan). */
export function BrandLogo({ size = 32, tone = 'default', className }: BrandLogoProps) {
  const onBrand = tone === 'onBrand'
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span aria-hidden className={cn('grid shrink-0 place-items-center', onBrand && 'rounded-md bg-white')} style={{ width: size, height: size, padding: onBrand ? size * 0.12 : 0 }}>
        <img src={markUrl} alt="" className="size-full object-contain" />
      </span>
      <span className={cn('font-heading text-lg font-extrabold tracking-tight', onBrand ? 'text-white' : 'text-text')}>
        My<span className={onBrand ? 'text-white' : 'text-brand'}>Ruang</span>
      </span>
    </div>
  )
}
