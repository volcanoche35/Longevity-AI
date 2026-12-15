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

/** "Salı, 16 Aralık" */
export function formatToday(date: Date): string {
  const weekday = date.toLocaleDateString('tr-TR', { weekday: 'long' })
  const dayMonth = date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  return `${weekday}, ${dayMonth}`
}
