/**
 * Rapor metni → taslak satırlar + tahlil tarihi (spec Bölüm 5, Task 4).
 *
 * Akış: redactIdentifiers ile kimlik satırları atılır → kalan metinde her belirteç satırı
 * findAnalyte + parseValue + parseRange + parseLabFlag ile yapılandırılır. Aynı belirteç
 * iki kez geçerse İLKİ kazanır. Tahlil tarihi "numune/tahlil/rapor tarihi" satırından ISO'ya
 * çevrilir; doğum tarihi zaten reddedilir. Ham satır saklanmaz (sourceLine maskeli satırdır).
 */

import { findAnalyte } from './catalog'
import { parseValue, parseRange, parseLabFlag } from './interpret'
import { redactIdentifiers } from './redact'

export interface DraftRow {
  analyteCode: string
  valueText: string
  unit: string
  rangeText: string
  labFlag: 'L' | 'H' | 'LL' | 'HH' | null
  sourceLine: string
}

export interface ParsedReport {
  takenOn: string | null
  rows: DraftRow[]
}

function pad2(n: string): string {
  return n.length === 1 ? '0' + n : n
}

function toIsoDate(line: string): string | null {
  let m = line.match(/(\d{4})[-.](\d{1,2})[-.](\d{1,2})/)
  if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`
  m = line.match(/(\d{1,2})[-./](\d{1,2})[-./](\d{4})/)
  if (m) return `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`
  return null
}

const SAMPLE_DATE_RE = /numune\s*tarihi|tahlil\s*tarihi|rapor\s*tarihi|örnek\s*tarihi/i

function parseRow(line: string, end: number): DraftRow | null {
  const restRaw = line.slice(end).replace(/^[\s:;|–—-]+/, '').trim()
  if (!restRaw) return null
  const rest = restRaw
    .replace(/(\d)\s*[-–—]\s*(\d)/g, '$1-$2')
    .replace(/\s*([<>≤≥])\s*/g, '$1')
  const tokens = rest.split(/\s+/).filter(Boolean)

  let valueText = ''
  let idx = 0
  for (; idx < tokens.length; idx++) {
    if (parseValue(tokens[idx])) {
      valueText = tokens[idx]
      idx++
      break
    }
  }
  if (!valueText) return null

  const tail = tokens.slice(idx)
  let rangeText = ''
  let labFlag: DraftRow['labFlag'] = null
  let unit = ''

  for (const t of tail) {
    if (!rangeText && (/^\d[\d.,]*-[\d.,]+$/.test(t) || /^[<>≤≥][\d.,]+$/.test(t))) rangeText = t
  }
  for (const t of tail) {
    if (t === rangeText) continue
    const f = parseLabFlag(t)
    if (f) { labFlag = f; break }
  }
  for (const t of tail) {
    if (t === rangeText) continue
    if (parseLabFlag(t)) continue
    if (/[a-zA-Zµμ%/]/.test(t)) { unit = t; break }
  }

  return { analyteCode: '', valueText, unit, rangeText, labFlag, sourceLine: line.trim() }
}

export function parseReportText(text: string): ParsedReport {
  const redacted = redactIdentifiers(text).text
  const lines = redacted.split(/\r?\n/)

  let takenOn: string | null = null
  for (const line of lines) {
    if (SAMPLE_DATE_RE.test(line)) {
      const iso = toIsoDate(line)
      if (iso) { takenOn = iso; break }
    }
  }

  const rows: DraftRow[] = []
  const seen = new Set<string>()
  for (const line of lines) {
    const match = findAnalyte(line)
    if (!match) continue
    const code = match.analyte.code as string
    if (seen.has(code)) continue
    const row = parseRow(line, match.end)
    if (!row) continue
    row.analyteCode = code
    rows.push(row)
    seen.add(code)
  }

  return { takenOn, rows }
}
