/**
 * Bilgi mimarisi — navigasyonun TEK kaynağı (alt bar, masaüstü yan menü, avatar
 * menüsü, üst bar başlığı).
 *
 * Kural: yan menüde (NAV_GROUPS + NAV_ACCOUNT) her uygulama rotası bulunur. Mobilde
 * alt bar 4 sekmedir; geri kalan her rota avatar menüsündedir (NAV_MENU), yani her
 * rota her ekran genişliğinde erişilebilir. Yeni sayfa eklenince buraya da
 * eklenmelidir; scripts/test-nav.cjs eksik rotayı yakalar.
 */

/** Marka adı tek yerde; "AI" vurgusu yazıda yok. */
export const BRAND_NAME = 'Longevity'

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

const REMINDERS: NavItem = { href: '/reminders', label: 'Hatırlatmalar', icon: 'bell' }
const INTERACTIONS: NavItem = { href: '/interactions', label: 'Etkileşim', icon: 'overlap' }
const INFORMATION: NavItem = { href: '/information', label: 'Kullanım bilgisi', icon: 'info' }

/** Mobil alt bar: her gün dönülen dört ekran. */
export const NAV_TABS: NavItem[] = [TODAY, SUPPLEMENTS, LABS, CHAT]

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Günlük',
    items: [TODAY, SUPPLEMENTS, TRACKING, REMINDERS],
  },
  {
    title: 'Sağlık verisi',
    items: [LABS, INTERACTIONS],
  },
  {
    title: 'Destek',
    items: [CHAT, INFORMATION],
  },
]

export const NAV_PROFILE: NavItem = { href: '/profile', label: 'Profil', icon: 'profile' }

/** Menünün altına sabitlenen hesap bölümü. */
export const NAV_ACCOUNT: NavItem[] = [NAV_PROFILE, { href: '/settings', label: 'Ayarlar', icon: 'sliders' }]

export const NAV_ALL: NavItem[] = [...NAV_GROUPS.flatMap(group => group.items), ...NAV_ACCOUNT]

/** Mobil avatar menüsü: hesap + alt barda olmayan her rota. */
export const NAV_MENU: NavItem[] = [...NAV_ACCOUNT, TRACKING, REMINDERS, INTERACTIONS, INFORMATION]

/** "/labs" → "/labs" ve "/labs/…" için etkin; "/labs-eski" için değil. */
export function isActiveRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function routeLabel(pathname: string): string {
  return NAV_ALL.find(item => isActiveRoute(pathname, item.href))?.label ?? BRAND_NAME
}
