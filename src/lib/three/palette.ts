/**
 * Three.js sahneleri için saf renk / uniform yardımcıları (scripts/test-three-hero.cjs).
 *
 * Renkler çalışma anında CSS token'larından (getComputedStyle) okunur; burada yalnız
 * çözümleme yapılır. FALLBACK_PALETTE, değişken okunamazsa kullanılan yedektir ve
 * globals.css değerleriyle birebir aynıdır (test denetler). src/lib hex yasağından muaftır.
 */
import type { DayTone } from '../today'

export type RGB = [number, number, number]
export type ThemeId = 'light' | 'dark'

/** Hero aura'nın en yüksek opaklığı — metin her zaman okunur kalsın diye düşük. */
export const AURA_MAX_ALPHA = 0.5
/** İşaretçi paralaksının en büyük kayması (UV birimi). */
export const PARALLAX_MAX = 0.15

export const FALLBACK_PALETTE: Record<ThemeId, Record<'primary' | DayTone, string>> = {
  light: { primary: '#2E7D71', morning: '#965E0B', midday: '#18737F', evening: '#68479A', night: '#2F4B7C' },
  dark: { primary: '#6FC2B3', morning: '#E9B45F', midday: '#6CC5D4', evening: '#B79CE8', night: '#94B4E6' },
}

/** Marka orb'unun ışık rengi (nötr, tema bağımsız). */
export const ORB_LIGHT: RGB = [1, 1, 1]

export const toneVar = (tone: DayTone): string => `--t-${tone}`

/** "#RGB" | "#RRGGBB" | "#RRGGBBAA" | "rgb()/rgba()" → [r,g,b] 0..1; çözülemezse null. Alfa yok sayılır. */
export function parseCssColor(value: string | null | undefined): RGB | null {
  if (typeof value !== 'string') return null
  const v = value.trim()
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i)
  if (hex) {
    let h = hex[1]
    if (h.length <= 4) h = h.slice(0, 3).split('').map(ch => ch + ch).join('')
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as RGB
  }
  const rgb = v.match(/^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i)
  if (rgb) {
    const parts = rgb.slice(1, 4).map(Number)
    if (parts.some(n => n > 255)) return null
    return parts.map(n => n / 255) as RGB
  }
  return null
}

export interface ThreeColors {
  /** uColorA — tema --primary */
  a: RGB
  /** uColorB — zaman tonu (--t-*) */
  b: RGB
}

/** CSS'ten okunan değerleri çözer; okunamayan her renk tema + ton fallback'ine düşer. */
export function resolveThreeColors(
  css: { primary?: string | null; tone?: string | null },
  ctx: { theme: ThemeId; tone: DayTone },
): ThreeColors {
  const fallback = FALLBACK_PALETTE[ctx.theme] ?? FALLBACK_PALETTE.light
  return {
    a: parseCssColor(css.primary) ?? (parseCssColor(fallback.primary) as RGB),
    b: parseCssColor(css.tone) ?? (parseCssColor(fallback[ctx.tone]) as RGB),
  }
}

export const boolUniform = (value: boolean): 0 | 1 => (value ? 1 : 0)

/** 0–100 yüzde → 0..1 (kırpılmış; geçersiz → 0). */
export function progressUniform(percent: number): number {
  if (!Number.isFinite(percent)) return 0
  return Math.min(1, Math.max(0, percent / 100))
}

const clamp1 = (n: number) => Math.min(1, Math.max(-1, n))

/** İşaretçi konumu → paralaks hedefi [x, y] (±PARALLAX_MAX; y yukarı pozitif, GL yönü). */
export function parallaxTarget(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): [number, number] {
  if (!(rect.width > 0) || !(rect.height > 0)) return [0, 0]
  const nx = clamp1(((clientX - rect.left) / rect.width) * 2 - 1)
  const ny = clamp1(((clientY - rect.top) / rect.height) * 2 - 1)
  return [nx * PARALLAX_MAX, -ny * PARALLAX_MAX]
}

export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t
