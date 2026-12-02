/**
 * Ana sayfadaki "Tahlillerim" kartının özeti. Yorum ÜRETMEZ: yalnız son raporun
 * kayıtlı işaretlerini sayar ve hangi satırların önce görüneceğini seçer.
 */
import type { Interpretation } from './interpret'
import type { LabReport, LabResult } from './store'

export interface LabSummary {
  takenOn: string
  total: number
  /** Laboratuvarın kendi kritik işareti (LL/HH). */
  critical: number
  /** Aralık dışı (L/H). */
  outside: number
  shown: LabResult[]
}

const rank = (value: Interpretation): number =>
  value === 'LL' || value === 'HH' ? 0 : value === 'L' || value === 'H' ? 1 : 2

/** En yeni rapor (aynı günse son eklenen); kritik ve aralık dışı satırlar önce, kalanı rapor sırasında. */
export function summarizeLatestReport(reports: LabReport[], limit = 3): LabSummary | null {
  const latest = reports
    .filter(report => report.results.length > 0)
    .sort((a, b) => b.takenOn.localeCompare(a.takenOn) || b.createdAt.localeCompare(a.createdAt))[0]
  if (!latest) return null
  const ranks = latest.results.map(result => rank(result.interpretation))
  return {
    takenOn: latest.takenOn,
    total: latest.results.length,
    critical: ranks.filter(value => value === 0).length,
    outside: ranks.filter(value => value === 1).length,
    shown: [...latest.results].sort((a, b) => rank(a.interpretation) - rank(b.interpretation)).slice(0, limit),
  }
}
