/**
 * Bugün ekranının özet satırı — saf fonksiyonlar (scripts/test-today.cjs).
 *
 * "2/4 alındı · sıradaki: 21:30": alınan = bugünkü işaretlerden envanterde hâlâ
 * bulunan satırlar; sıradaki = alınmamış satırların şimdiden (dahil) sonraki en
 * erken planlı saati. Saat planı olmayan satır sayıma girer, "sıradaki"ye girmez.
 */
import { minutesOf, normalizeSchedule } from './schedule'

export interface TodayRow {
  id: string
  schedule: string[]
}

export interface TodaySummary {
  taken: number
  total: number
  /** 0–100, tamsayı. */
  percent: number
  /** "HH:MM" ya da yoksa null. */
  next: string | null
}

export function summarizeToday(rows: readonly TodayRow[], takenIds: readonly string[], nowMinutes: number): TodaySummary {
  const takenSet = new Set(takenIds)
  let taken = 0
  let next: string | null = null
  for (const row of rows) {
    if (takenSet.has(row.id)) {
      taken++
      continue
    }
    for (const time of normalizeSchedule(row.schedule)) {
      if (minutesOf(time) >= nowMinutes && (next === null || time < next)) next = time
    }
  }
  const total = rows.length
  return { taken, total, percent: total === 0 ? 0 : Math.round((taken / total) * 100), next }
}

export function todaySummaryLine({ taken, total, next }: TodaySummary): string {
  return `${taken}/${total} alındı · ${next ? `sıradaki: ${next}` : 'sıradaki yok'}`
}

/** Satırın solunda gösterilen saat: geçerli en erken planlı saat. */
export function rowTime(row: TodayRow): string | null {
  return normalizeSchedule(row.schedule)[0] ?? null
}

/* ── Katlanabilir saat grupları ───────────────────────────────────────
   Durum localStorage'da { "Sabah": true } biçiminde: true = kapalı. Anahtar yoksa
   grup AÇIKTIR (varsayılan). Bozuk/yabancı içerik sessizce boş haritaya düşer. */

export const COLLAPSED_STORAGE_KEY = 'biotrack.today.collapsed.v1'

export type CollapsedMap = Readonly<Record<string, true>>

const EMPTY_COLLAPSED: CollapsedMap = Object.freeze({})

/** JSON → { grup: true }. Yalnız boş olmayan string anahtar + `true` değer kabul edilir. */
export function readCollapsed(json: string | null | undefined): CollapsedMap {
  if (!json) return EMPTY_COLLAPSED
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return EMPTY_COLLAPSED
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return EMPTY_COLLAPSED
  const out: Record<string, true> = {}
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (key.trim() && value === true) out[key] = true
  }
  return Object.keys(out).length ? out : EMPTY_COLLAPSED
}

/** Grubu çevirir; yeni harita döner (girdi değişmez). Açılan grup haritadan silinir. */
export function toggleCollapsed(map: CollapsedMap, name: string): CollapsedMap {
  if (map[name]) {
    const next: Record<string, true> = { ...map }
    delete next[name]
    return next
  }
  return { ...map, [name]: true }
}

export function isCollapsed(map: CollapsedMap, name: string): boolean {
  return map[name] === true
}

/** Saate göre selam: 05–11 Günaydın · 12–17 İyi günler · 18–04 İyi akşamlar. Ad yoksa yalnız selam. */
export function greeting(hour: number, name?: string | null): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24
  const word = h >= 5 && h < 12 ? 'Günaydın' : h >= 12 && h < 18 ? 'İyi günler' : 'İyi akşamlar'
  const first = (name ?? '').trim().split(/\s+/)[0]
  return first ? `${word}, ${first}` : word
}

/** "Salı, 16 Aralık" */
export function formatToday(date: Date): string {
  const weekday = date.toLocaleDateString('tr-TR', { weekday: 'long' })
  const dayMonth = date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  return `${weekday}, ${dayMonth}`
}
