/**
 * Tek ikon seti: lucide-react. Uygulamadaki tüm ikonlar bu sarmalayıcıdan geçer;
 * eski emoji kullanımlarının karşılığı burada (ICONS) merkezde tutulur.
 *
 * Kurallar (tasarım planı, Global Constraints):
 *  - 1.5px çizgi, 20 veya 24px boyut (küçük satır içi kullanımda 16).
 *  - Renk currentColor: ikon, bulunduğu metnin rengini alır; renk yalnız anlam taşır.
 *  - Dekoratif ikonlar aria-hidden; anlam taşıyorsa `label` verilir.
 */
import {
  Ban,
  Bell,
  Brain,
  Check,
  ChartColumn,
  Clock,
  Dna,
  Dumbbell,
  ExternalLink,
  FileText,
  Fish,
  Handshake,
  Heart,
  Info,
  KeyRound,
  Leaf,
  Lightbulb,
  Moon,
  Pencil,
  Pill,
  Scale,
  SendHorizontal,
  Settings,
  Shield,
  Sparkles,
  Stethoscope,
  Sun,
  Target,
  Trash2,
  TriangleAlert,
  Utensils,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'

export const ICONS = {
  alert: TriangleAlert,
  ban: Ban,
  bell: Bell,
  brain: Brain,
  chart: ChartColumn,
  check: Check,
  clock: Clock,
  close: X,
  dna: Dna,
  dumbbell: Dumbbell,
  edit: Pencil,
  'external-link': ExternalLink,
  'file-text': FileText,
  fish: Fish,
  handshake: Handshake,
  heart: Heart,
  info: Info,
  key: KeyRound,
  leaf: Leaf,
  lightbulb: Lightbulb,
  moon: Moon,
  pill: Pill,
  scale: Scale,
  send: SendHorizontal,
  settings: Settings,
  shield: Shield,
  sparkles: Sparkles,
  stethoscope: Stethoscope,
  sun: Sun,
  target: Target,
  trash: Trash2,
  utensils: Utensils,
  zap: Zap,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof ICONS

export function isIconName(value: unknown): value is IconName {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ICONS, value)
}

interface IconProps {
  name: IconName
  /** 16 (satır içi) · 20 (varsayılan) · 24 (başlık) */
  size?: 16 | 20 | 24
  strokeWidth?: number
  className?: string
  /** Verilirse ikon erişilebilir ad taşır; verilmezse dekoratiftir. */
  label?: string
}

export default function Icon({ name, size = 20, strokeWidth = 1.5, className, label }: IconProps) {
  const Component = ICONS[name]
  return (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      absoluteStrokeWidth
      className={className ? `icon ${className}` : 'icon'}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
    />
  )
}

/**
 * Kategori işareti: ikon değil, küçük harf monogramı (tasarım dili §3.2 —
 * "kategori ayrımı monogram ya da renk noktasıyla yapılır, ikonla değil").
 * Kategori bilinmiyorsa nötr hap ikonu.
 */
export function CategoryMark({ category }: { category?: string | null }) {
  const letter = (category ?? '').trim().charAt(0).toLocaleUpperCase('tr-TR')
  if (!letter) {
    return <span className="cat-mark" aria-hidden="true"><Icon name="pill" size={16} /></span>
  }
  return <span className="cat-mark" aria-hidden="true">{letter}</span>
}
