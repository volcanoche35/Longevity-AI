/**
 * Kan tahlili depolama + trend (spec Bölüm 6, Task 5).
 *
 * - Doğrulama saf fonksiyon: gelecek tarih, boş sonuç, rıza yok ve bilinmeyen belirteç reddedilir.
 * - interpretation SUNUCU tarafında yeniden hesaplanır; istemcinin gönderdiği değer YOK SAYILIR.
 * - Yerel (localStorage 'biotrack.labs.v1') + Supabase çift dal (wellness.ts kalıbı).
 * - Raw en düşük seviyede snippet saklanmaz; yalnız yapılandırılmış satırlar (KVKK).
 */

import { readRaw, writeRaw, removeRaw } from '../local-store'
import { supabase, isRemoteMode, currentUserId } from '../supabase'
import { getAnalyte, normalizeUnit } from './catalog'
import { interpret, parseValue, parseRange, parseLabFlag, type Interpretation } from './interpret'

export const LABS_KEY = 'biotrack.labs.v1'
export const LAB_CONSENT_VERSION = 'lab-1.0'

export type LabFlag = 'L' | 'H' | 'LL' | 'HH'

export interface LabResult {
  analyteCode: string
  loinc: string
  value: number | null
  comparator: '<' | '>' | null
  unit: string
  refLow: number | null
  refHigh: number | null
  refText: string
  labFlag: LabFlag | null
  interpretation: Interpretation
}

export interface LabReport {
  id: string
  /** YYYY-MM-DD */
  takenOn: string
  source: 'manual' | 'pdf'
  consentVersion: string
  /** ISO datetime */
  createdAt: string
  results: LabResult[]
}

export interface DraftRowInput {
  analyteCode: string
  valueText?: string
  value?: number
  unit?: string
  rangeText?: string
  refLow?: number | null
  refHigh?: number | null
  labFlag?: string | null
  /** İstemcinin gönderdiği işaret — YOK SAYILIR (sunucu yeniden hesaplar). */
  interpretation?: string
}

export interface ReportInput {
  takenOn: string
  source?: 'manual' | 'pdf'
  consent?: boolean
  consentVersion?: string
  results?: DraftRowInput[]
}

export type ValidateResult = { ok: true; report: LabReport } | { ok: false; errors: string[] }
export type SaveResult = { ok: true; report: LabReport } | { ok: false; errors: string[] }
export type MutationResult = { ok: true } | { ok: false; error: string }

/* ── gün yardımcıları ─────────────────────────────────────────────── */

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const pad = (n: number) => String(n).padStart(2, '0')

function isIsoDay(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = DAY_RE.exec(value)
  if (!m) return false
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const probe = new Date(year, month - 1, day)
  return probe.getFullYear() === year && probe.getMonth() === month - 1 && probe.getDate() === day
}

function todayIso(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

/* ── doğrulama ────────────────────────────────────────────────────── */

function parseResultRow(raw: unknown, lineNo: number, errors: string[]): LabResult | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(`${lineNo}. satır geçersiz.`)
    return null
  }
  const r = raw as Record<string, unknown>
  const analyteCode = typeof r.analyteCode === 'string' ? r.analyteCode : ''
  const analyte = getAnalyte(analyteCode)
  if (!analyte) {
    errors.push(`${lineNo}. satır: bilinmeyen belirteç.`)
    return null
  }

  let value: number | null = null
  let comparator: '<' | '>' | null = null
  if (typeof r.valueText === 'string' && r.valueText.trim()) {
    const pv = parseValue(r.valueText)
    if (pv) { value = pv.value; comparator = pv.comparator }
  } else if (typeof r.value === 'number' && Number.isFinite(r.value)) {
    value = r.value
  }
  if (value === null) {
    errors.push(`${lineNo}. satır: değer okunamadı.`)
    return null
  }

  let low: number | null = null
  let high: number | null = null
  let refText = ''
  if (typeof r.rangeText === 'string' && r.rangeText.trim()) {
    const pr = parseRange(r.rangeText)
    if (pr) { low = pr.low; high = pr.high; refText = pr.text }
  }
  if (low === null && high === null) {
    if (typeof r.refLow === 'number' && Number.isFinite(r.refLow)) low = r.refLow
    if (typeof r.refHigh === 'number' && Number.isFinite(r.refHigh)) high = r.refHigh
  }

  const labFlag = parseLabFlag(typeof r.labFlag === 'string' ? r.labFlag : '')
  // İstemcinin r.interpretation'ı bilinçli olarak YOK SAYILIR.
  const interpretation = interpret({ value, comparator, low, high, labFlag })
  const unit = typeof r.unit === 'string' && r.unit.trim() ? r.unit.trim() : (analyte.units[0] ?? '')

  return {
    analyteCode: analyte.code,
    loinc: analyte.loinc,
    value,
    comparator,
    unit,
    refLow: low,
    refHigh: high,
    refText,
    labFlag,
    interpretation,
  }
}

export function validateReportInput(input: unknown, now = new Date()): ValidateResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['Kayıt bir nesne olmalı.'] }
  }
  const row = input as Record<string, unknown>
  const errors: string[] = []

  const takenOn = typeof row.takenOn === 'string' ? row.takenOn.trim() : ''
  if (!isIsoDay(takenOn)) {
    errors.push('Tahlil tarihi geçerli bir gün olmalı (YYYY-AA-GG).')
  } else if (takenOn > todayIso(now)) {
    errors.push('Gelecek bir tarihe tahlil eklenemez.')
  }

  if (row.consent !== true && row.consentVersion !== LAB_CONSENT_VERSION) {
    errors.push('Devam etmek için tahlil verisi işleme onayı gerekli.')
  }

  const rawRows = Array.isArray(row.results) ? row.results : []
  if (rawRows.length === 0) errors.push('En az bir tahlil satırı gerekli.')

  const results: LabResult[] = []
  rawRows.forEach((raw, i) => {
    const parsed = parseResultRow(raw, i + 1, errors)
    if (parsed) results.push(parsed)
  })

  if (errors.length > 0) return { ok: false, errors }

  return {
    ok: true,
    report: {
      id: newId(),
      takenOn,
      source: row.source === 'pdf' ? 'pdf' : 'manual',
      consentVersion: LAB_CONSENT_VERSION,
      createdAt: (now instanceof Date ? now : new Date()).toISOString(),
      results,
    },
  }
}

/* ── trend ────────────────────────────────────────────────────────── */

export interface SeriesPoint {
  takenOn: string
  value: number
  interpretation: Interpretation
  unit: string
}
export interface LabSeries {
  points: SeriesPoint[]
  mixedUnits: boolean
}

/** Bir belirteç için tarih-sıralı değer serisi; farklı birim varsa mixedUnits=true (çeviri yok, D3). */
export function buildSeries(reports: LabReport[], code: string): LabSeries {
  const points: SeriesPoint[] = []
  const units = new Set<string>()
  for (const report of Array.isArray(reports) ? reports : []) {
    for (const res of report.results ?? []) {
      if (res.analyteCode !== code) continue
      if (res.value === null || !Number.isFinite(res.value)) continue
      points.push({ takenOn: report.takenOn, value: res.value, interpretation: res.interpretation, unit: res.unit })
      units.add(normalizeUnit(res.unit || ''))
    }
  }
  points.sort((a, b) => (a.takenOn < b.takenOn ? -1 : a.takenOn > b.takenOn ? 1 : 0))
  return { points, mixedUnits: units.size > 1 }
}

/* ── yerel depo ───────────────────────────────────────────────────── */

interface StoredFile { v: 1; reports: LabReport[] }

function sanitizeResult(x: Record<string, unknown>): LabResult {
  const flag = x.labFlag
  const interp = x.interpretation
  return {
    analyteCode: typeof x.analyteCode === 'string' ? x.analyteCode : '',
    loinc: typeof x.loinc === 'string' ? x.loinc : '',
    value: typeof x.value === 'number' && Number.isFinite(x.value) ? x.value : null,
    comparator: x.comparator === '<' || x.comparator === '>' ? x.comparator : null,
    unit: typeof x.unit === 'string' ? x.unit : '',
    refLow: typeof x.refLow === 'number' ? x.refLow : null,
    refHigh: typeof x.refHigh === 'number' ? x.refHigh : null,
    refText: typeof x.refText === 'string' ? x.refText : '',
    labFlag: flag === 'L' || flag === 'H' || flag === 'LL' || flag === 'HH' ? flag : null,
    interpretation:
      interp === 'L' || interp === 'N' || interp === 'H' || interp === 'LL' || interp === 'HH' || interp === 'unknown'
        ? interp
        : 'unknown',
  }
}

function sanitizeReport(item: unknown): LabReport | null {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null
  const r = item as Record<string, unknown>
  if (typeof r.id !== 'string' || !isIsoDay(r.takenOn)) return null
  if (!Array.isArray(r.results)) return null
  const results = r.results
    .filter((res): res is Record<string, unknown> => Boolean(res && typeof res === 'object' && !Array.isArray(res)))
    .map(sanitizeResult)
  return {
    id: r.id,
    takenOn: r.takenOn,
    source: r.source === 'pdf' ? 'pdf' : 'manual',
    consentVersion: typeof r.consentVersion === 'string' ? r.consentVersion : LAB_CONSENT_VERSION,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
    results,
  }
}

function parseStored(raw: string | null): LabReport[] {
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!parsed || typeof parsed !== 'object') return []
  const box = parsed as Record<string, unknown>
  const list = Array.isArray(box.reports) ? box.reports : Array.isArray(parsed) ? parsed : []
  const out: LabReport[] = []
  for (const item of list) {
    const report = sanitizeReport(item)
    if (report) out.push(report)
  }
  out.sort((a, b) => (a.takenOn < b.takenOn ? -1 : a.takenOn > b.takenOn ? 1 : 0))
  return out
}

function readLocal(): LabReport[] {
  return parseStored(readRaw(LABS_KEY).raw)
}

function writeLocal(reports: LabReport[]): MutationResult {
  try {
    const file: StoredFile = { v: 1, reports }
    writeRaw(LABS_KEY, JSON.stringify(file))
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Cihaz depolamasına yazılamadı.' }
  }
}

/** Cihazdaki raporlar, tarihe göre artan; bozuk JSON çökme yapmaz. */
export function readLabReports(): LabReport[] {
  return readLocal()
}

/* ── Supabase eşleme ──────────────────────────────────────────────── */

type RemoteRow = Record<string, unknown>

function mapRemoteReport(row: RemoteRow): LabReport {
  const rawResults = Array.isArray(row.lab_results) ? (row.lab_results as RemoteRow[]) : []
  const results: LabResult[] = rawResults.map(x => ({
    analyteCode: typeof x.analyte_code === 'string' ? x.analyte_code : '',
    loinc: typeof x.loinc === 'string' ? x.loinc : '',
    value: typeof x.value === 'number' ? x.value : null,
    comparator: x.comparator === '<' || x.comparator === '>' ? x.comparator : null,
    unit: typeof x.unit === 'string' ? x.unit : '',
    refLow: typeof x.ref_low === 'number' ? x.ref_low : null,
    refHigh: typeof x.ref_high === 'number' ? x.ref_high : null,
    refText: typeof x.ref_text === 'string' ? x.ref_text : '',
    labFlag: x.lab_flag === 'L' || x.lab_flag === 'H' || x.lab_flag === 'LL' || x.lab_flag === 'HH' ? x.lab_flag : null,
    interpretation:
      x.interpretation === 'L' || x.interpretation === 'N' || x.interpretation === 'H' ||
      x.interpretation === 'LL' || x.interpretation === 'HH' || x.interpretation === 'unknown'
        ? x.interpretation
        : 'unknown',
  }))
  return {
    id: typeof row.id === 'string' ? row.id : '',
    takenOn: typeof row.taken_on === 'string' ? row.taken_on : '',
    source: row.source === 'pdf' ? 'pdf' : 'manual',
    consentVersion: typeof row.consent_version === 'string' ? row.consent_version : LAB_CONSENT_VERSION,
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    results,
  }
}

/* ── async API (yerel + Supabase çift dal) ────────────────────────── */

export async function loadLabReportsAsync(): Promise<LabReport[]> {
  if (!isRemoteMode() || !supabase) return readLocal()
  const userId = await currentUserId()
  if (!userId) return readLocal()
  const { data, error } = await supabase
    .from('lab_reports')
    .select('id, taken_on, source, consent_version, created_at, lab_results(analyte_code, loinc, value, comparator, unit, ref_low, ref_high, ref_text, lab_flag, interpretation)')
    .eq('user_id', userId)
    .order('taken_on', { ascending: true })
  if (error) throw new Error(`Tahliller yüklenemedi: ${error.message}`)
  return ((data ?? []) as RemoteRow[]).map(mapRemoteReport)
}

export async function saveLabReportAsync(input: unknown, now = new Date()): Promise<SaveResult> {
  const validation = validateReportInput(input, now)
  if (!validation.ok) return { ok: false, errors: validation.errors }
  const report = validation.report

  if (!isRemoteMode() || !supabase) {
    const reports = readLocal()
    reports.push(report)
    const written = writeLocal(reports)
    return written.ok ? { ok: true, report } : { ok: false, errors: [written.error] }
  }

  const userId = await currentUserId()
  if (!userId) return { ok: false, errors: ['Kaydetmek için giriş yapmalısın.'] }
  const { error: reportError } = await supabase.from('lab_reports').insert({
    id: report.id,
    user_id: userId,
    taken_on: report.takenOn,
    source: report.source,
    consent_version: report.consentVersion,
    created_at: report.createdAt,
  })
  if (reportError) return { ok: false, errors: [reportError.message] }

  const rows = report.results.map(res => ({
    report_id: report.id,
    user_id: userId,
    analyte_code: res.analyteCode,
    loinc: res.loinc,
    value: res.value,
    comparator: res.comparator,
    unit: res.unit,
    ref_low: res.refLow,
    ref_high: res.refHigh,
    ref_text: res.refText,
    interpretation: res.interpretation,
    lab_flag: res.labFlag,
  }))
  const { error: resultsError } = await supabase.from('lab_results').insert(rows)
  if (resultsError) {
    await supabase.from('lab_reports').delete().eq('id', report.id)
    return { ok: false, errors: [resultsError.message] }
  }
  return { ok: true, report }
}

export async function deleteLabReportAsync(id: string): Promise<MutationResult> {
  if (!isRemoteMode() || !supabase) return writeLocal(readLocal().filter(r => r.id !== id))
  const { error } = await supabase.from('lab_reports').delete().eq('id', id)
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function clearLabsAsync(): Promise<MutationResult> {
  if (!isRemoteMode() || !supabase) {
    try {
      removeRaw(LABS_KEY)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Tahliller silinemedi.' }
    }
  }
  const userId = await currentUserId()
  if (!userId) return { ok: false, error: 'Giriş yapmalısın.' }
  const { error } = await supabase.from('lab_reports').delete().eq('user_id', userId)
  return error ? { ok: false, error: error.message } : { ok: true }
}
