'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ANALYTES, getAnalyte, normalizeUnit, type AnalyteCode } from '@/lib/labs/catalog'
import {
  INTERPRETATION_LABEL,
  interpret,
  parseLabFlag,
  parseRange,
  parseValue,
  type Comparator,
  type Interpretation,
} from '@/lib/labs/interpret'
import { parseReportText, type DraftRow } from '@/lib/labs/parse-report'
import { extractPdfText } from '@/lib/labs/pdf-text'
import { evaluateLabRules, type LabNote } from '@/lib/labs/rules'
import {
  LABS_KEY,
  buildSeries,
  clearLabsAsync,
  deleteLabReportAsync,
  loadLabReportsAsync,
  saveLabReportAsync,
  type LabFlag,
  type LabReport,
  type LabResult,
  type MutationResult,
  type SeriesPoint,
} from '@/lib/labs/store'
import { KVKK_SECTIONS, LAB_CONSENT_LABEL } from '@/lib/kvkk'
import { listSupplements, onDemoChange, type ClientSupplement } from '@/lib/data'
import { onStorageKey } from '@/lib/local-store'
import { isRemoteMode } from '@/lib/supabase'
import { todayKey } from '@/lib/wellness'
import Icon from './icon'
import './labs.css'

/* ── biçim yardımcıları ─────────────────────────────────────────── */

const MAX_PDF_BYTES = 20 * 1024 * 1024
const FLAG_OPTIONS: { value: LabFlag; label: string }[] = [
  { value: 'L', label: 'L · düşük' },
  { value: 'H', label: 'H · yüksek' },
  { value: 'LL', label: 'LL · kritik' },
  { value: 'HH', label: 'HH · kritik' },
]
const ANALYTE_OPTIONS = [...ANALYTES].sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr'))

const analyteName = (code: string) => getAnalyte(code)?.nameTr ?? code
const isCritical = (value: Interpretation) => value === 'LL' || value === 'HH'
const isOutside = (value: Interpretation) => value === 'L' || value === 'H'

/** Binlik ayracı yok: "1.250" hem 1250 hem 1,25 gibi okunabilirdi. */
const formatNumber = (value: number) =>
  value.toLocaleString('tr-TR', { useGrouping: false, maximumFractionDigits: 6 })

function formatDay(day: string, month: 'long' | 'short' = 'long'): string {
  const [y, m, d] = day.split('-').map(Number)
  if (!y || !m || !d) return day
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month, year: 'numeric' })
}

const dayTime = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const date = new Date(dayTime(day))
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day
}

function formatRange(result: LabResult): string {
  if (result.refText) return result.refText
  if (result.refLow !== null && result.refHigh !== null) {
    return `${formatNumber(result.refLow)}–${formatNumber(result.refHigh)}`
  }
  if (result.refLow !== null) return `≥ ${formatNumber(result.refLow)}`
  if (result.refHigh !== null) return `≤ ${formatNumber(result.refHigh)}`
  return 'girilmedi'
}

const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback

const focusSoon = (id: string) => {
  window.requestAnimationFrame(() => document.getElementById(id)?.focus())
}

/* ── küçük parçalar ─────────────────────────────────────────────── */

const BADGE_ICON: Record<Interpretation, string | null> = { L: '↓', N: null, H: '↑', LL: '↓↓', HH: '↑↑', unknown: '–' }

function Badge({ value }: { value: Interpretation }) {
  return (
    <span className="labs-badge" data-flag={value}>
      {BADGE_ICON[value] === null ? <Icon name="check" size={16} /> : <span aria-hidden="true">{BADGE_ICON[value]}</span>}
      {INTERPRETATION_LABEL[value]}
    </span>
  )
}

/** Yıkıcı eylem: tetikleyici yerinde soruya dönüşür; odak güvenli seçenekte başlar. */
function ConfirmButton({ label, question, confirmLabel, onConfirm }: {
  label: string
  question: string
  confirmLabel: string
  onConfirm: () => void | Promise<void>
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const triggerId = useId()

  const cancel = () => {
    setAsking(false)
    focusSoon(triggerId)
  }
  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  if (!asking) {
    return (
      <button type="button" id={triggerId} className="labs-ghost" onClick={() => setAsking(true)}>
        {label}
      </button>
    )
  }
  return (
    <div
      className="labs-confirm"
      role="group"
      aria-label={question}
      onKeyDown={event => {
        if (event.key === 'Escape' && !busy) cancel()
      }}
    >
      <p>{question}</p>
      <div className="labs-actions">
        <button type="button" className="labs-danger" disabled={busy} onClick={confirm}>
          {busy ? 'Siliniyor…' : confirmLabel}
        </button>
        <button type="button" className="labs-ghost" disabled={busy} autoFocus onClick={cancel}>
          Vazgeç
        </button>
      </div>
    </div>
  )
}

function NoteCard({ note }: { note: LabNote }) {
  return (
    <li className="labs-note" data-kind={note.kind}>
      <p className="labs-note-title">
        {note.kind === 'urgent' ? 'Laboratuvarın kritik işareti · ' : ''}
        {analyteName(note.analyteCode)}
      </p>
      <p className="labs-note-text">{note.text}</p>
      <ul className="labs-sources" aria-label="Kaynaklar">
        {note.sources.map(source => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.label}
              {'\u00a0'}<Icon name="external-link" size={16} />
              <span className="labs-sr"> (yeni sekmede açılır)</span>
            </a>
          </li>
        ))}
      </ul>
    </li>
  )
}

/* ── ekleme formu (elle giriş = PDF onay ekranı) ────────────────── */

interface FormRow {
  id: number
  analyteCode: string
  valueText: string
  unit: string
  rangeText: string
  labFlag: LabFlag | ''
  /** Maskeli PDF satırı; yalnız bellekte durur, kaydedilmez. */
  sourceLine: string
}
type RowErrors = Partial<Record<'analyteCode' | 'valueText' | 'unit' | 'rangeText', string>>

const emptyRow = (id: number): FormRow => ({
  id, analyteCode: '', valueText: '', unit: '', rangeText: '', labFlag: '', sourceLine: '',
})
const isBlank = (row: FormRow) =>
  !row.analyteCode && !row.valueText.trim() && !row.unit.trim() && !row.rangeText.trim() && !row.labFlag

/**
 * Depo, boş birimi katalogdaki ilk birimle doldurur ve okunamayan aralığı sessizce atar.
 * Kullanıcının raporundan farklı bir kayıt oluşmasın diye ikisi de burada düzelttirilir.
 */
function checkRow(row: FormRow): RowErrors {
  const errors: RowErrors = {}
  if (!row.analyteCode) errors.analyteCode = 'Belirteç seç.'
  if (!row.valueText.trim()) errors.valueText = 'Değeri yaz.'
  else if (!parseValue(row.valueText)) errors.valueText = 'Değer okunamadı. Örnek: 18,4 veya <0,5'
  if (!row.unit.trim()) errors.unit = 'Birimi rapordaki gibi yaz.'
  if (row.rangeText.trim() && !parseRange(row.rangeText)) {
    errors.rangeText = 'Aralık okunamadı. Örnek: 30-100, <200 veya >40'
  }
  return errors
}

/**
 * parse-report, "mIU/L" ve "U/L" gibi birimlerdeki "/L"yi laboratuvarın "L" (düşük) işareti sanıyor:
 * birim boş kalıyor, gerçek işaret (HH dahil) kayboluyor. Bu satırlarda birim ve işaret kaynak satırdan
 * yeniden okunur. Ayrıştırıcı düzeltilince bu işlev kaldırılabilir.
 */
function repairPerLitre(row: DraftRow): DraftRow {
  const tokens = row.sourceLine.split(/\s+/)
  const unitIndex = tokens.findIndex(token => /^\S+\/L$/i.test(token))
  if (unitIndex < 0) return row
  const valueIndex = tokens.findIndex(token => token.endsWith(row.valueText.replace(/^[<>≤≥]/, '')))
  const labFlag = tokens
    .filter((_, index) => index > valueIndex && index !== unitIndex)
    .map(parseLabFlag)
    .find(flag => flag !== null) ?? null
  return { ...row, unit: tokens[unitIndex], labFlag }
}

function RowEditor({ row, index, usedCodes, showErrors, canRemove, onChange, onRemove }: {
  row: FormRow
  index: number
  usedCodes: Set<string>
  showErrors: boolean
  canRemove: boolean
  onChange: (change: Partial<FormRow>) => void
  onRemove: () => void
}) {
  const base = `labs-row-${row.id}`
  const errors = showErrors && !isBlank(row) ? checkRow(row) : {}
  const value = parseValue(row.valueText)
  const range = parseRange(row.rangeText)
  const preview = interpret({
    value: value?.value ?? null,
    comparator: value?.comparator ?? null,
    low: range?.low ?? null,
    high: range?.high ?? null,
    labFlag: row.labFlag || null,
  })
  const units = getAnalyte(row.analyteCode)?.units ?? []
  const invalid = (key: keyof RowErrors) => ({
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${base}-${key}-error` : undefined,
  })
  const errorText = (key: keyof RowErrors) =>
    errors[key] ? <span id={`${base}-${key}-error`} className="labs-field-error">{errors[key]}</span> : null

  return (
    <fieldset className="labs-row">
      <legend className="labs-sr">{`${index + 1}. sonuç${row.analyteCode ? `: ${analyteName(row.analyteCode)}` : ''}`}</legend>
      <div className="labs-row-head">
        <span className="labs-row-no" aria-hidden="true">{index + 1}. sonuç</span>
        {canRemove ? (
          <button type="button" className="labs-ghost" aria-label={`${index + 1}. sonucu kaldır`} onClick={onRemove}>
            Kaldır
          </button>
        ) : null}
      </div>

      {row.sourceLine ? (
        <div className="labs-source-line">
          <span>PDF’te okunan satır</span>
          <code>{row.sourceLine}</code>
        </div>
      ) : null}

      <div className="labs-grid">
        <div className="labs-field labs-field-wide">
          <label className="labs-label" htmlFor={`${base}-analyte`}>Belirteç</label>
          <select
            id={`${base}-analyte`}
            className="labs-input"
            value={row.analyteCode}
            {...invalid('analyteCode')}
            onChange={event => onChange({ analyteCode: event.target.value })}
          >
            <option value="">Seç…</option>
            {ANALYTE_OPTIONS.map(item => (
              <option
                key={item.code}
                value={item.code}
                disabled={item.code !== row.analyteCode && usedCodes.has(item.code)}
              >
                {item.nameTr}
              </option>
            ))}
          </select>
          {errorText('analyteCode')}
        </div>

        <div className="labs-field">
          <label className="labs-label" htmlFor={`${base}-value`}>Değer</label>
          <input
            id={`${base}-value`}
            className="labs-input"
            value={row.valueText}
            maxLength={24}
            autoComplete="off"
            placeholder="örn. 18,4"
            {...invalid('valueText')}
            onChange={event => onChange({ valueText: event.target.value })}
          />
          {errorText('valueText')}
        </div>

        <div className="labs-field">
          <label className="labs-label" htmlFor={`${base}-unit`}>Birim</label>
          <input
            id={`${base}-unit`}
            className="labs-input"
            value={row.unit}
            maxLength={24}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            list={`${base}-units`}
            placeholder={units[0] ? `örn. ${units[0]}` : 'örn. ng/mL'}
            {...invalid('unit')}
            onChange={event => onChange({ unit: event.target.value })}
          />
          <datalist id={`${base}-units`}>
            {units.map(unit => <option key={unit} value={unit} />)}
          </datalist>
          {errorText('unit')}
        </div>

        <div className="labs-field">
          <label className="labs-label" htmlFor={`${base}-range`}>Lab aralığı</label>
          <input
            id={`${base}-range`}
            className="labs-input"
            value={row.rangeText}
            maxLength={40}
            autoComplete="off"
            placeholder="örn. 30-100"
            {...invalid('rangeText')}
            onChange={event => onChange({ rangeText: event.target.value })}
          />
          {errorText('rangeText')}
        </div>

        <div className="labs-field">
          <label className="labs-label" htmlFor={`${base}-flag`}>Lab işareti</label>
          <select
            id={`${base}-flag`}
            className="labs-input"
            value={row.labFlag}
            onChange={event => onChange({ labFlag: event.target.value as LabFlag | '' })}
          >
            <option value="">Yok</option>
            {FLAG_OPTIONS.map(flag => <option key={flag.value} value={flag.value}>{flag.label}</option>)}
          </select>
        </div>
      </div>

      <div className="labs-preview" role="status">
        {value ? (
          <>
            <span>
              Okunan: <b>{value.comparator ?? ''}{formatNumber(value.value)} {row.unit.trim()}</b>
            </span>
            <Badge value={preview} />
          </>
        ) : (
          <span>Değeri yazınca işaret burada görünür.</span>
        )}
      </div>
    </fieldset>
  )
}

function LabForm({ remote, onSaved, onClose }: {
  remote: boolean
  onSaved: (report: LabReport) => void | Promise<void>
  onClose: () => void
}) {
  const today = todayKey()
  const nextId = useRef(1)
  const formRef = useRef<HTMLFormElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [takenOn, setTakenOn] = useState('')
  /** Tarih PDF'ten geldiyse, yeni PDF seçilince eskisi taşınmaz. */
  const [dateFromPdf, setDateFromPdf] = useState(false)
  const [rows, setRows] = useState<FormRow[]>(() => [emptyRow(0)])
  const [consent, setConsent] = useState(false)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [errors, setErrors] = useState<string[]>([])
  const [pdfStatus, setPdfStatus] = useState('')
  const [pdfError, setPdfError] = useState('')
  const [askDiscard, setAskDiscard] = useState(false)

  const filled = rows.filter(row => !isBlank(row))
  const usedCodes = new Set(rows.map(row => row.analyteCode).filter(Boolean))
  const dateError = !isRealDay(takenOn)
    ? 'Tahlilin yapıldığı günü seç.'
    : takenOn > today
      ? 'Gelecek bir tarih seçilemez.'
      : ''
  const showDateError = attempts > 0 && Boolean(dateError)
  const dirty = filled.length > 0 || Boolean(takenOn)

  useEffect(() => {
    if (attempts > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempts])

  const updateRow = (id: number, change: Partial<FormRow>) => {
    setRows(current => current.map(row => (row.id === id ? { ...row, ...change } : row)))
    setErrors([])
  }
  const addRow = () => {
    const id = nextId.current++
    setRows(current => [...current, emptyRow(id)])
    focusSoon(`labs-row-${id}-analyte`)
  }
  const removeRow = (id: number) => {
    setRows(current => current.filter(row => row.id !== id))
    setErrors([])
    focusSoon('labs-add-row')
  }

  const readPdf = async (file: File) => {
    setPdfStatus('')
    setPdfError('')
    if (file.size > MAX_PDF_BYTES) {
      setPdfError('Bu dosya 20 MB’tan büyük. Daha küçük bir PDF seç veya değerleri elle ekle.')
      return
    }
    setReading(true)
    try {
      const { text } = await extractPdfText(await file.arrayBuffer())
      if (!text.trim()) {
        setPdfError('Bu PDF’te okunabilir metin yok; taranmış bir görüntü olabilir. Değerleri elle ekleyebilirsin.')
        return
      }
      const parsed = parseReportText(text)
      if (parsed.rows.length === 0) {
        setPdfError('Bu PDF’te tanıdığımız bir belirteç bulunamadı. Değerleri elle ekleyebilirsin.')
        return
      }
      // Elle yazılanlar korunur; önceki PDF'in satırları yenisiyle değişir.
      const manual = rows.filter(row => !row.sourceLine && !isBlank(row))
      const manualCodes = new Set(manual.map(row => row.analyteCode))
      const imported = parsed.rows
        .filter(row => !manualCodes.has(row.analyteCode))
        .map(repairPerLitre)
        .map((row): FormRow => ({ ...row, id: nextId.current++, labFlag: row.labFlag ?? '' }))
      const next = [...manual, ...imported]
      setRows(next.length > 0 ? next : [emptyRow(nextId.current++)])

      const date = parsed.takenOn && isRealDay(parsed.takenOn) && parsed.takenOn <= today ? parsed.takenOn : ''
      if (date) {
        setTakenOn(date)
        setDateFromPdf(true)
      } else if (dateFromPdf) {
        setTakenOn('')
        setDateFromPdf(false)
      }
      const dateMissing = !date && (dateFromPdf || !takenOn)
      setAttempts(0)
      setErrors([])
      setPdfStatus(
        `PDF’ten ${imported.length} sonuç forma aktarıldı. Kaydetmeden önce her satırı raporunla karşılaştır.` +
        (dateMissing ? ' Tahlil tarihi bulunamadı; tarihi sen seç.' : ''),
      )
    } catch {
      setPdfError('PDF açılamadı. Dosya bozuk veya parola korumalı olabilir. Başka bir PDF seç ya da değerleri elle ekle.')
    } finally {
      setReading(false)
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!consent || saving || reading) return
    setErrors([])
    if (filled.length === 0) {
      setAttempts(count => count + 1)
      setErrors(['En az bir sonuç ekle.'])
      return
    }
    if (dateError || filled.some(row => Object.keys(checkRow(row)).length > 0)) {
      setAttempts(count => count + 1)
      setErrors(['Bazı alanlar eksik veya okunamıyor. İşaretli alanları düzelt.'])
      return
    }
    setSaving(true)
    try {
      const result = await saveLabReportAsync({
        takenOn,
        source: filled.some(row => row.sourceLine) ? 'pdf' : 'manual',
        consent: true,
        results: filled.map(row => ({
          analyteCode: row.analyteCode,
          valueText: row.valueText,
          unit: row.unit,
          rangeText: row.rangeText,
          labFlag: row.labFlag || null,
        })),
      })
      if (result.ok) await onSaved(result.report)
      else setErrors(result.errors)
    } catch (error) {
      setErrors([messageOf(error, 'Tahlil kaydedilemedi. Tekrar dene.')])
    } finally {
      setSaving(false)
    }
  }

  return (
    <form ref={formRef} className="labs-card labs-form" aria-labelledby="labs-form-title" noValidate onSubmit={handleSubmit}>
      <div>
        <h2 id="labs-form-title" className="labs-card-title" tabIndex={-1}>Tahlil ekle</h2>
        <p className="labs-muted">Raporundaki değerleri olduğu gibi gir. PDF seçersen formu senin için doldururuz; son kontrol sende.</p>
      </div>

      <div className="labs-import">
        <div>
          <p className="labs-import-title">PDF’ten doldur <span>isteğe bağlı</span></p>
          <p className="labs-fine" id="labs-pdf-hint">PDF bu cihazda okunur; dosya yüklenmez ve saklanmaz.</p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void readPdf(file)
          }}
        />
        <button
          type="button"
          className="labs-secondary"
          aria-describedby="labs-pdf-hint"
          disabled={reading || saving}
          onClick={() => fileRef.current?.click()}
        >
          {reading ? 'PDF okunuyor…' : 'PDF seç'}
        </button>
        <p className="labs-import-status" role="status">{pdfStatus}</p>
        {pdfError ? <p className="labs-error" role="alert">{pdfError}</p> : null}
      </div>

      <div className="labs-field">
        <label className="labs-label" htmlFor="labs-date">Tahlil tarihi</label>
        <input
          id="labs-date"
          type="date"
          className="labs-input"
          value={takenOn}
          max={today}
          aria-invalid={showDateError || undefined}
          aria-describedby={showDateError ? 'labs-date-error' : undefined}
          onChange={event => {
            setTakenOn(event.target.value)
            setDateFromPdf(false)
            setErrors([])
          }}
        />
        {showDateError ? <span id="labs-date-error" className="labs-field-error">{dateError}</span> : null}
      </div>

      <div className="labs-rows">
        <div>
          <h3 className="labs-subtitle">Sonuçlar</h3>
          <p className="labs-fine">
            Aralığı ve işareti yalnız raporunda yazıyorsa gir. Uygulama kendi referans aralığını üretmez.
          </p>
        </div>
        {rows.map((row, index) => (
          <RowEditor
            key={row.id}
            row={row}
            index={index}
            usedCodes={usedCodes}
            showErrors={attempts > 0}
            canRemove={rows.length > 1}
            onChange={change => updateRow(row.id, change)}
            onRemove={() => removeRow(row.id)}
          />
        ))}
        <button type="button" id="labs-add-row" className="labs-secondary" onClick={addRow}>
          + Elle satır ekle
        </button>
      </div>

      <div className="labs-consent">
        <details className="labs-details">
          <summary>Aydınlatma Metni’ni oku</summary>
          <div className="labs-kvkk" tabIndex={0} role="region" aria-label="Aydınlatma Metni">
            {KVKK_SECTIONS.map(section => (
              <section key={section.title}>
                <h4>{section.title}</h4>
                <p>{section.body}</p>
              </section>
            ))}
          </div>
        </details>
        <label className="labs-check">
          <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
          <span>{LAB_CONSENT_LABEL}</span>
        </label>
      </div>

      {errors.length > 0 ? (
        <ul className="labs-error" role="alert">
          {errors.map(error => <li key={error}>{error}</li>)}
        </ul>
      ) : null}

      {askDiscard ? (
        <div className="labs-confirm" role="group" aria-label="Taslaktan çıkılsın mı?">
          <p>Kaydedilmemiş değerler silinecek. Formdan çıkılsın mı?</p>
          <div className="labs-actions">
            <button type="button" className="labs-danger" onClick={onClose}>Çık ve sil</button>
            <button type="button" className="labs-ghost" autoFocus onClick={() => setAskDiscard(false)}>Düzenlemeye dön</button>
          </div>
        </div>
      ) : (
        <div className="labs-actions">
          <button
            type="submit"
            className="labs-primary"
            disabled={!consent || saving || reading}
            aria-describedby="labs-save-hint"
          >
            {saving ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
          <button type="button" className="labs-ghost" disabled={saving} onClick={() => (dirty ? setAskDiscard(true) : onClose())}>
            Vazgeç
          </button>
        </div>
      )}
      <p id="labs-save-hint" className="labs-fine">
        {!consent
          ? 'Kaydetmek için yukarıdaki onay kutusunu işaretle.'
          : remote
            ? 'Yalnız formdaki değerler hesabına kaydedilir.'
            : 'Yalnız formdaki değerler bu cihaza kaydedilir.'}
      </p>
    </form>
  )
}

/* ── rapor ayrıntısı ────────────────────────────────────────────── */

function ReportDetail({ report, inventory, inventoryFailed, onDelete }: {
  report: LabReport
  inventory: ClientSupplement[] | null
  inventoryFailed: boolean
  onDelete: () => Promise<void>
}) {
  const notes = useMemo(
    () => evaluateLabRules(
      report.results.map(result => ({
        analyteCode: result.analyteCode as AnalyteCode,
        interpretation: result.interpretation,
      })),
      (inventory ?? []).map(item => ({ name: item.name })),
    ),
    [report, inventory],
  )
  const urgent = notes.filter(note => note.kind === 'urgent')
  const general = notes.filter(note => note.kind === 'rule')

  return (
    <>
      {urgent.length > 0 ? (
        <ul className="labs-notes" aria-label="Öncelikli uyarılar">
          {urgent.map((note, index) => <NoteCard key={`${note.ruleId}-${index}`} note={note} />)}
        </ul>
      ) : null}

      <ul className="labs-results" aria-label="Sonuçlar">
        {report.results.map((result, index) => (
          <li key={`${result.analyteCode}-${index}`} className="labs-result">
            <span className="labs-result-name">{analyteName(result.analyteCode)}</span>
            <span className="labs-result-value">
              {result.value === null ? '—' : `${result.comparator ?? ''}${formatNumber(result.value)}`}
              {' '}<small>{result.unit}</small>
            </span>
            <span className="labs-result-range">Lab aralığı: {formatRange(result)}</span>
            <Badge value={result.interpretation} />
          </li>
        ))}
      </ul>

      <div className="labs-notes-block">
        <h4 className="labs-subtitle">Takviyelerinle ilgili notlar</h4>
        {inventoryFailed ? (
          <p className="labs-empty">Takviye listen yüklenemedi; bu yüzden takviye notları gösterilemiyor.</p>
        ) : inventory === null ? (
          <p className="labs-muted">Takviye listen kontrol ediliyor…</p>
        ) : general.length > 0 ? (
          <ul className="labs-notes">
            {general.map(note => <NoteCard key={note.ruleId} note={note} />)}
          </ul>
        ) : (
          <p className="labs-empty">
            Bu rapor ve takviye listen için gösterilecek not yok. Bu, sonuçların değerlendirildiği anlamına gelmez;
            raporunu hekiminle paylaş.
          </p>
        )}
      </div>

      <ConfirmButton
        label="Bu raporu sil"
        question={`${formatDay(report.takenOn)} tarihli rapor kalıcı olarak silinsin mi?`}
        confirmLabel="Evet, sil"
        onConfirm={onDelete}
      />
    </>
  )
}

/* ── trend ──────────────────────────────────────────────────────── */

type TrendPoint = SeriesPoint & { comparator: Comparator | null }
const pointText = (point: TrendPoint) => `${point.comparator ?? ''}${formatNumber(point.value)} ${point.unit}`.trim()

function TrendChart({ points, name }: { points: TrendPoint[]; name: string }) {
  const width = 320
  const height = 176
  const left = 46
  const right = 14
  const top = 16
  const bottom = 138
  const times = points.map(point => dayTime(point.takenOn))
  const values = points.map(point => point.value)
  const start = times[0]
  const span = times[times.length - 1] - start
  const min = Math.min(...values)
  const max = Math.max(...values)
  const x = (time: number) => (span === 0 ? (left + width - right) / 2 : left + ((time - start) / span) * (width - left - right))
  const y = (value: number) => (max === min ? (top + bottom) / 2 : bottom - 12 - ((value - min) / (max - min)) * (bottom - top - 24))
  const first = points[0]
  const last = points[points.length - 1]

  return (
    <svg
      className="labs-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${name}: ${points.length} ölçüm. İlk ${formatDay(first.takenOn)}, ${pointText(first)}; son ${formatDay(last.takenOn)}, ${pointText(last)}. Tüm değerler aşağıdaki tabloda.`}
    >
      {(max === min ? [min] : [min, max]).map(value => (
        <g key={value}>
          <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="labs-chart-grid" />
          <text x={left - 8} y={y(value) + 3.5} textAnchor="end" className="labs-chart-label">{formatNumber(value)}</text>
        </g>
      ))}
      <line x1={left} x2={width - right} y1={bottom} y2={bottom} className="labs-chart-axis" />
      <polyline
        className="labs-chart-line"
        points={points.map((point, index) => `${x(times[index]).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')}
      />
      {points.map((point, index) => (
        <g key={`${point.takenOn}-${index}`} className="labs-chart-mark">
          <title>{`${formatDay(point.takenOn)} · ${pointText(point)} · ${INTERPRETATION_LABEL[point.interpretation]}`}</title>
          <circle cx={x(times[index])} cy={y(point.value)} r={13} className="labs-chart-hit" />
          <circle cx={x(times[index])} cy={y(point.value)} r={4.5} className="labs-chart-point" data-limit={point.comparator ? true : undefined} />
        </g>
      ))}
      {span === 0 ? (
        <text x={x(start)} y={bottom + 20} textAnchor="middle" className="labs-chart-label">{formatDay(first.takenOn, 'short')}</text>
      ) : (
        <>
          <text x={left} y={bottom + 20} textAnchor="start" className="labs-chart-label">{formatDay(first.takenOn, 'short')}</text>
          <text x={width - right} y={bottom + 20} textAnchor="end" className="labs-chart-label">{formatDay(last.takenOn, 'short')}</text>
        </>
      )}
    </svg>
  )
}

function TrendSection({ reports }: { reports: LabReport[] }) {
  const [picked, setPicked] = useState('')
  const options = useMemo(() => {
    const counts = new Map<string, number>()
    for (const report of reports) {
      for (const result of report.results) {
        if (result.value !== null) counts.set(result.analyteCode, (counts.get(result.analyteCode) ?? 0) + 1)
      }
    }
    return [...counts]
      .map(([code, count]) => ({ code, count, name: analyteName(code) }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr'))
  }, [reports])
  const code = options.some(option => option.code === picked) ? picked : options[0]?.code ?? ''

  const { points, groups, mixedUnits } = useMemo(() => {
    const series = buildSeries(reports, code)
    // buildSeries karşılaştırıcıyı taşımaz; "<0,5" düz 0,5 gibi görünmesin.
    const comparators = new Map<string, Comparator | null>()
    for (const report of reports) {
      for (const result of report.results) {
        if (result.analyteCode === code && result.comparator) {
          comparators.set(`${report.takenOn}|${result.value}|${result.unit}`, result.comparator)
        }
      }
    }
    const all: TrendPoint[] = series.points.map(point => ({
      ...point,
      comparator: comparators.get(`${point.takenOn}|${point.value}|${point.unit}`) ?? null,
    }))
    const byUnit = new Map<string, TrendPoint[]>()
    for (const point of all) {
      const key = normalizeUnit(point.unit)
      byUnit.set(key, [...(byUnit.get(key) ?? []), point])
    }
    return { points: all, groups: [...byUnit], mixedUnits: series.mixedUnits }
  }, [reports, code])

  if (!code) return null
  const name = analyteName(code)

  return (
    <section className="labs-card" aria-labelledby="labs-trend-title">
      <h2 id="labs-trend-title" className="labs-card-title">Zaman içindeki değişim</h2>
      <div className="labs-field">
        <label className="labs-label" htmlFor="labs-trend-code">Belirteç</label>
        <select id="labs-trend-code" className="labs-input" value={code} onChange={event => setPicked(event.target.value)}>
          {options.map(option => (
            <option key={option.code} value={option.code}>{`${option.name} (${option.count} ölçüm)`}</option>
          ))}
        </select>
      </div>

      {mixedUnits ? (
        <p className="labs-warning" role="note">
          Raporlarda farklı birimler var. Değerler çevrilmez; her birim ayrı gösterilir ve birbiriyle karşılaştırılmamalıdır.
        </p>
      ) : null}

      {groups.map(([unit, group]) => (
        <div key={unit} className="labs-trend-group">
          <h3 className="labs-subtitle">{name} <span>{group[0].unit}</span></h3>
          {group.length > 1 ? (
            <TrendChart points={group} name={name} />
          ) : (
            <p className="labs-empty">
              {mixedUnits ? 'Bu birimde' : 'Bu belirteç için'} tek ölçüm var: {formatDay(group[0].takenOn)}, {pointText(group[0])}.
              {' '}Grafik ikinci ölçümle başlar.
            </p>
          )}
        </div>
      ))}

      {points.length > 1 ? (
        <details className="labs-details">
          <summary>Değerleri tablo olarak gör</summary>
          <table className="labs-table">
            <caption className="labs-sr">{name} ölçümleri, en yeni önce</caption>
            <thead>
              <tr><th scope="col">Tarih</th><th scope="col">Değer</th><th scope="col">Durum</th></tr>
            </thead>
            <tbody>
              {[...points].reverse().map((point, index) => (
                <tr key={`${point.takenOn}-${index}`}>
                  <th scope="row">{formatDay(point.takenOn, 'short')}</th>
                  <td>{pointText(point)}</td>
                  <td>{INTERPRETATION_LABEL[point.interpretation]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}
      {points.some(point => point.comparator) ? (
        <p className="labs-fine">İçi boş nokta, “&lt;” veya “&gt;” ile bildirilen sınır değeridir; kesin ölçüm değildir.</p>
      ) : null}
      <p className="labs-fine">
        Çizgi yalnız kaydettiğin ölçümleri birleştirir; aradaki günler bilinmez. Laboratuvarlar farklı yöntem ve aralık
        kullanabilir. Değişimi hekiminle değerlendir.
      </p>
    </section>
  )
}

/* ── panel ──────────────────────────────────────────────────────── */

export default function LabsPanel() {
  const remote = isRemoteMode()
  // İlk render (sunucu dahil) daima "yükleniyor"; depolama yalnız effect içinde okunur.
  const [reports, setReports] = useState<LabReport[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [inventory, setInventory] = useState<ClientSupplement[] | null>(null)
  const [inventoryFailed, setInventoryFailed] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  /** undefined = en yeni rapor açık; null = kullanıcı hepsini kapattı. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [status, setStatus] = useState('')
  const [actionError, setActionError] = useState('')
  const loadSeq = useRef(0)

  const reload = useCallback(async () => {
    const seq = ++loadSeq.current
    try {
      const next = await loadLabReportsAsync()
      if (seq !== loadSeq.current) return
      setReports(next)
      setLoadError('')
    } catch (error) {
      if (seq === loadSeq.current) setLoadError(messageOf(error, 'Tahliller yüklenemedi.'))
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setState yalnız await sonrasında çalışır
    void reload()
    return onStorageKey(LABS_KEY, () => void reload())
  }, [reload])

  useEffect(() => {
    let alive = true
    const load = () => {
      listSupplements()
        .then(rows => {
          if (!alive) return
          setInventory(rows)
          setInventoryFailed(false)
        })
        .catch(() => {
          if (alive) setInventoryFailed(true)
        })
    }
    load()
    const off = onDemoChange(load)
    return () => {
      alive = false
      off()
    }
  }, [])

  const ordered = useMemo(
    () => [...(reports ?? [])].sort((a, b) => b.takenOn.localeCompare(a.takenOn) || b.createdAt.localeCompare(a.createdAt)),
    [reports],
  )
  const openId = picked === undefined ? ordered[0]?.id ?? null : picked

  const openForm = () => {
    setFormOpen(true)
    setStatus('')
    setActionError('')
    focusSoon('labs-form-title')
  }
  const closeForm = () => {
    setFormOpen(false)
    focusSoon('labs-add')
  }
  const handleSaved = async (report: LabReport) => {
    await reload()
    setPicked(report.id)
    setFormOpen(false)
    setStatus(`${formatDay(report.takenOn)} tarihli tahlil kaydedildi.`)
    focusSoon(`labs-report-${report.id}`)
  }
  const mutate = async (action: () => Promise<MutationResult>, done: string) => {
    setStatus('')
    setActionError('')
    try {
      const result = await action()
      if (!result.ok) {
        setActionError(result.error)
        return
      }
      await reload()
      setPicked(undefined)
      setStatus(done)
      focusSoon('labs-list-title')
    } catch (error) {
      setActionError(messageOf(error, 'Silinemedi. Tekrar dene.'))
    }
  }

  return (
    <div className="labs-shell">
      <header className="labs-head">
        <Link href="/tracking" className="labs-back"><span aria-hidden="true">← </span>Günlüğüm</Link>
        <h1 className="labs-title">Tahlillerim</h1>
        <p className="labs-lede">
          Kan tahlili sonuçlarını bir arada tut, zaman içindeki değişimi gör. İşaretler laboratuvarın kendi aralığına ve
          işaretine dayanır; tıbbi değerlendirme değildir. Sonuçların için hekimine danış.
        </p>
        {!formOpen ? (
          <button type="button" id="labs-add" className="labs-primary" onClick={openForm}>Tahlil ekle</button>
        ) : null}
      </header>

      <p className="labs-status" role="status">{status}</p>
      {actionError ? <p className="labs-error" role="alert">{actionError}</p> : null}

      {formOpen ? <LabForm remote={remote} onSaved={handleSaved} onClose={closeForm} /> : null}

      <section className="labs-card" aria-labelledby="labs-list-title" aria-busy={reports === null && !loadError}>
        <div className="labs-card-head">
          <h2 id="labs-list-title" className="labs-card-title" tabIndex={-1}>Raporlar</h2>
          {ordered.length > 0 ? <span className="labs-count">{ordered.length} rapor</span> : null}
        </div>

        {loadError ? (
          <div className="labs-error" role="alert">
            <p>{loadError}</p>
            <button type="button" className="labs-secondary" onClick={() => void reload()}>Yeniden dene</button>
          </div>
        ) : null}

        {reports === null ? (
          loadError ? null : <p className="labs-muted">Tahliller yükleniyor…</p>
        ) : ordered.length === 0 ? (
          <div className="labs-empty">
            <p className="labs-empty-title">Henüz tahlil yok</p>
            <p>Son raporunu hazırla: değerleri elle girebilir ya da laboratuvarın verdiği PDF’ten aktarabilirsin.</p>
          </div>
        ) : (
          <ul className="labs-reports">
            {ordered.map(report => {
              const open = report.id === openId
              const critical = report.results.filter(result => isCritical(result.interpretation)).length
              const outside = report.results.filter(result => isOutside(result.interpretation)).length
              return (
                <li key={report.id} className="labs-report">
                  <h3>
                    <button
                      type="button"
                      id={`labs-report-${report.id}`}
                      className="labs-report-toggle"
                      aria-expanded={open}
                      aria-controls={`labs-detail-${report.id}`}
                      onClick={() => setPicked(open ? null : report.id)}
                    >
                      <span className="labs-report-main">
                        <span className="labs-report-date">{formatDay(report.takenOn)}</span>
                        <span className="labs-report-meta">
                          <span className="labs-chip">{report.source === 'pdf' ? 'PDF' : 'Elle giriş'}</span>
                          <span>{report.results.length} sonuç</span>
                          {critical > 0 ? <span className="labs-meta-critical">{critical} kritik işaret</span> : null}
                          {outside > 0 ? <span>{outside} aralık dışı</span> : null}
                        </span>
                      </span>
                      <span className="labs-chevron" aria-hidden="true">⌄</span>
                    </button>
                  </h3>
                  <div id={`labs-detail-${report.id}`} className="labs-detail" hidden={!open}>
                    {open ? (
                      <ReportDetail
                        report={report}
                        inventory={inventory}
                        inventoryFailed={inventoryFailed}
                        onDelete={() => mutate(() => deleteLabReportAsync(report.id), 'Rapor silindi.')}
                      />
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {ordered.length > 0 ? <TrendSection reports={ordered} /> : null}

      <footer className="labs-foot">
        <p className="labs-fine">
          {remote
            ? 'Tahlil değerlerin hesabında saklanır.'
            : 'Tahlil değerlerin yalnız bu cihazda saklanır.'}
          {' '}PDF dosyası ve kimlik bilgilerin saklanmaz. Bu ekran tanı koymaz, tedavi önermez.
        </p>
        {ordered.length > 0 ? (
          <ConfirmButton
            label="Tüm tahlilleri sil"
            question={`${ordered.length} raporun tamamı kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`}
            confirmLabel="Evet, tümünü sil"
            onConfirm={() => mutate(clearLabsAsync, 'Tüm tahliller silindi.')}
          />
        ) : null}
      </footer>
    </div>
  )
}
