/**
 * Bilgi mimarisi — navigasyonun TEK kaynağı (alt bar + menü + üst bar başlığı).
 *
 * Kural: menüde (NAV_GROUPS + NAV_ACCOUNT) her uygulama rotası bulunur; alt bar
 * yalnız en sık kullanılan beş rotanın kısayoludur. Yeni sayfa eklenince buraya da
 * eklenmelidir; scripts/test-nav.cjs eksik rotayı yakalar.
 */

export type NavIconKind =
  | 'today' | 'pill' | 'journal' | 'flask' | 'chat'
  | 'bell' | 'overlap' | 'info' | 'profile' | 'sliders'

export interface NavItem {
  href: string
  label: string
  icon: NavIconKind
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

const TODAY: NavItem = { href: '/dashboard', label: 'Bugün', icon: 'today' }
const SUPPLEMENTS: NavItem = { href: '/supplements', label: 'Takviyeler', icon: 'pill' }
const TRACKING: NavItem = { href: '/tracking', label: 'Günlüğüm', icon: 'journal' }
const LABS: NavItem = { href: '/labs', label: 'Tahlillerim', icon: 'flask' }
const CHAT: NavItem = { href: '/chat', label: 'Asistan', icon: 'chat' }

/** Alt bar: her gün ya da düzenli dönülen ekranlar. */
export const NAV_TABS: NavItem[] = [TODAY, SUPPLEMENTS, TRACKING, LABS, CHAT]

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Günlük',
    items: [TODAY, SUPPLEMENTS, TRACKING, { href: '/reminders', label: 'Hatırlatmalar', icon: 'bell' }],
  },
  {
    title: 'Sağlık verisi',
    items: [LABS, { href: '/interactions', label: 'Etkileşim', icon: 'overlap' }],
  },
  {
    title: 'Destek',
    items: [CHAT, { href: '/information', label: 'Kullanım bilgisi', icon: 'info' }],
  },
]

export const NAV_PROFILE: NavItem = { href: '/profile', label: 'Profil', icon: 'profile' }

/** Menünün altına sabitlenen hesap bölümü. */
export const NAV_ACCOUNT: NavItem[] = [NAV_PROFILE, { href: '/settings', label: 'Ayarlar', icon: 'sliders' }]

export const NAV_ALL: NavItem[] = [...NAV_GROUPS.flatMap(group => group.items), ...NAV_ACCOUNT]

/** "/labs" → "/labs" ve "/labs/…" için etkin; "/labs-eski" için değil. */
export function isActiveRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function routeLabel(pathname: string): string {
  return NAV_ALL.find(item => isActiveRoute(pathname, item.href))?.label ?? 'LongevityAI'
}
