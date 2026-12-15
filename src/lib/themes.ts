// Temalar — tek kaynak. "Eczacı defteri": açık (varsayılan) + koyu.
// Renkler globals.css'te: :root = açık, [data-theme="dark"] = koyu.
// Önizleme sırası: zemin, kart, ana renk, metin (test-themes.cjs token'larla eşitliğini denetler).
export type ThemeId = 'light' | 'dark'
export interface ThemeDef { id: ThemeId; name: string; mode: 'dark' | 'light'; preview: string[] }
export const THEMES: ThemeDef[] = [
  { id: 'light', name: 'Açık', mode: 'light', preview: ['#F5F2EB', '#FFFFFF', '#2E7D71', '#1C211F'] },
  { id: 'dark', name: 'Koyu', mode: 'dark', preview: ['#0F1412', '#18201D', '#6FC2B3', '#ECEFEC'] },
]
export const DEFAULT_THEME: ThemeId = 'light'

/** Eski 10 temalık sürümden kalan id'ler → yeni 2 tema. layout.tsx erken betiği de LEGACY_DARK'ı bilir. */
export const LEGACY_LIGHT = ['kagit', 'kum', 'nane', 'lavanta'] as const
export const LEGACY_DARK = ['indigo', 'zeytin', 'venedik', 'okyanus', 'erik', 'narenciye'] as const

/** localStorage'dan gelen herhangi bir değeri geçerli tema id'sine çevirir. */
export function normalizeThemeId(id: string | null | undefined): ThemeId {
  if (id === 'light' || id === 'dark') return id
  if (!id) return DEFAULT_THEME
  if ((LEGACY_DARK as readonly string[]).includes(id)) return 'dark'
  if ((LEGACY_LIGHT as readonly string[]).includes(id)) return 'light'
  return DEFAULT_THEME
}
