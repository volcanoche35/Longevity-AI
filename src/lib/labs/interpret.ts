/**
 * Tahlil değeri işaretleme (Faz 0) — FHIR v3 ObservationInterpretation alt kümesi.
 *
 * Öncelik (spec Bölüm 4): laboratuvar işareti > lab aralığından hesap > 'unknown'.
 * Uygulama kendi referans aralığını veya kritik eşiğini ÜRETMEZ:
 *  - 'LL'/'HH' yalnız laboratuvarın kendi kritik/panik işaretinden gelir.
 *  - Aralık ve işaret yoksa sonuç 'unknown' ("Aralık bilinmiyor").
 * Sınırlar dahildir (FHIR Range: low/high inclusive).
 */

export type Interpretation = 'L' | 'N' | 'H' | 'LL' | 'HH' | 'unknown'
export type LabFlag = 'L' | 'H' | 'LL' | 'HH'
export type Comparator = '<' | '>'

export const INTERPRETATION_LABEL: Record<Interpretation, string> = {
  L: 'Aralığın altında',
  N: 'Aralıkta',
  H: 'Aralığın üstünde',
  LL: 'Lab: kritik düşük',
  HH: 'Lab: kritik yüksek',
  unknown: 'Aralık bilinmiyor',
}

const NUM = String.raw`\d[\d.,]*`

/**
 * TR/EN sayı: "18,4" → 18.4, "1.250" → 1250 (binlik), "1.250,5" → 1250.5, "1,250.5" → 1250.5.
 * İki ayraç varsa sondaki ondalıktır. Tek nokta + tam 3 hane + sıfırla başlamayan tam kısım = binlik.
 */
export function parseNumber(raw: string): number | null {
  const s = raw.trim()
  if (!/^\d[\d.,]*$/.test(s)) return null
  const dots = (s.match(/\./g) ?? []).length
  const commas = (s.match(/,/g) ?? []).length
  let normalized: string
  if (dots && commas) {
    const decimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.'
    const thousands = decimal === ',' ? '.' : ','
    normalized = s.split(thousands).join('').replace(decimal, '.')
    if ((normalized.match(/\./g) ?? []).length > 1) return null
  } else if (dots > 1 || commas > 1) {
    return null
  } else if (dots === 1) {
    const [int, frac] = s.split('.')
    normalized = frac.length === 3 && !/^0/.test(int) ? int + frac : s
  } else if (commas === 1) {
    normalized = s.replace(',', '.')
  } else {
    normalized = s
  }
  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}

/** "<0,5", "≥3", "18,4" → değer + karşılaştırıcı. */
export function parseValue(raw: string): { value: number; comparator: Comparator | null } | null {
  const m = raw.trim().match(new RegExp(`^([<>≤≥])?\\s*(${NUM})$`))
  if (!m) return null
  const value = parseNumber(m[2])
  if (value === null) return null
  const sign = m[1]
  const comparator: Comparator | null = sign === '<' || sign === '≤' ? '<' : sign === '>' || sign === '≥' ? '>' : null
  return { value, comparator }
}

/** "30-100", "0,4 – 4,8", "< 200", ">40", "(13.5-17.5)". Ters aralık reddedilir. */
export function parseRange(raw: string): { low: number | null; high: number | null; text: string } | null {
  const text = raw.trim()
  if (!text) return null
  const body = text.replace(/^\(|\)$/g, '').trim()
  const both = body.match(new RegExp(`^(${NUM})\\s*[-–—]\\s*(${NUM})$`))
  if (both) {
    const low = parseNumber(both[1])
    const high = parseNumber(both[2])
    if (low === null || high === null || low > high) return null
    return { low, high, text }
  }
  const upper = body.match(new RegExp(`^[<≤]\\s*(${NUM})$`))
  if (upper) {
    const high = parseNumber(upper[1])
    return high === null ? null : { low: null, high, text }
  }
  const lower = body.match(new RegExp(`^[>≥]\\s*(${NUM})$`))
  if (lower) {
    const low = parseNumber(lower[1])
    return low === null ? null : { low, high: null, text }
  }
  return null
}

function fold(s: string): string {
  return s.toLocaleLowerCase('tr').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ı/g, 'i').replace(/i̇/g, 'i')
}

/** Laboratuvarın kendi işareti. "Normal"/"N"/boş → null (işaret yok). */
export function parseLabFlag(raw: string): LabFlag | null {
  const s = fold(raw.trim())
  if (!s) return null
  if (s === 'hh') return 'HH'
  if (s === 'll') return 'LL'
  const up = /yuksek|↑|\bh\b|high/.test(s)
  const down = /dusuk|↓|\bl\b|low/.test(s)
  const critical = /kritik|panik|critical|panic/.test(s)
  if (up && !down) return critical ? 'HH' : 'H'
  if (down && !up) return critical ? 'LL' : 'L'
  return null
}

export interface InterpretInput {
  value: number | null
  comparator: Comparator | null
  low: number | null
  high: number | null
  labFlag: LabFlag | null
}

export function interpret({ value, comparator, low, high, labFlag }: InterpretInput): Interpretation {
  if (labFlag) return labFlag
  if (value === null || !Number.isFinite(value)) return 'unknown'
  if (low === null && high === null) return 'unknown'
  if (comparator === '<') {
    if (low !== null && value <= low) return 'L'
    if (low === null && high !== null && value <= high) return 'N'
    return 'unknown'
  }
  if (comparator === '>') {
    if (high !== null && value >= high) return 'H'
    if (high === null && low !== null && value >= low) return 'N'
    return 'unknown'
  }
  if (low !== null && value < low) return 'L'
  if (high !== null && value > high) return 'H'
  return 'N'
}
