import './brand-mark.css'

interface BrandMarkProps {
  size?: number
  /** Erişilebilir ad. Boş bırakılırsa işaret dekoratiftir (yanında marka adı yazılıysa). */
  label?: string
}

/**
 * Marka işareti — statik "eczane damgası": tek çizgi daire, içinde L harfi ve
 * küçük bir artı. Tek renk (currentColor), animasyon/parıltı/degrade yok.
 * Uygulamadaki tüm logo kullanımları bu bileşenden geçer.
 */
export default function BrandMark({ size = 32, label = '' }: BrandMarkProps) {
  const decorative = label.trim() === ''
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      focusable="false"
    >
      <circle cx="16" cy="16" r="14.25" />
      <path d="M11.5 9v13.5H20" />
      <path d="M20.5 8.5v5M18 11h5" />
    </svg>
  )
}
