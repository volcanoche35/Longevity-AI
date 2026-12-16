'use client'

import { useState, useEffect, useMemo, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { listSupplements, addSupplement as createSupplement, removeSupplement as deleteRow, verifyIngredient, type VerifiedIngredient } from '@/lib/data'
import { suggest, findEntry, catalogSize, type CatalogEntry } from '@/lib/catalog'
import ThemeSelect from '@/components/theme-select'
import DoseEditor, { ScheduleEditor } from '@/components/dose-editor'
import InteractionPanel from '@/components/interaction-panel'
import UsageDisclosure from '@/components/usage-disclosure'
import { usePreferences, type Preferences } from '@/lib/preferences'
import { interactionsFor, type InteractionKind } from '@/lib/supplement-interactions'
import { unitsForForm, validateDose, dailyIntakeSummary, emptyPart, type DosePlan } from '@/lib/dosage'
import { loadProfile, onProfileChange } from '@/lib/profile'
import Icon, { CategoryMark, type IconName } from '@/components/icon'
import { Check, Clock3, Moon, Plus, RefreshCw, Sparkles, Sun, SunMedium, Sunset, Timer, TriangleAlert, Utensils, X, type LucideIcon } from 'lucide-react'
import { getUsageAdvice, applyAdvice, type UsageAdviceOptions } from '@/lib/usage-advisor-client'
import { adviceForSupplementsMap, isAdviceApplied, profileChips, type AdviceItem } from '@/lib/usage-advisor'
import type { HealthProfile } from '@/lib/health-profile'
import './supplements.css'

interface Supplement { id: string; name: string; dosage: string; frequency: string; time_of_day: string; notes: string; schedule: string[] }

const TIMES = ['Sabah', 'Öğle', 'Akşam', 'Gece']
/** Saat dilimi → ikon + renk tonu (Bugün ekranıyla aynı dil; globals.css data-tone). */
const TIME_META: Record<string, { icon: LucideIcon; tone: string }> = {
  Sabah: { icon: Sun, tone: 'morning' },
  Öğle: { icon: SunMedium, tone: 'midday' },
  Akşam: { icon: Sunset, tone: 'evening' },
  Gece: { icon: Moon, tone: 'night' },
}
const OTHER_TIME = { icon: Clock3, tone: 'other' }
const FORMS = ['Hap', 'Kapsül', 'Damla', 'Toz', 'Sıvı', 'Diğer']

const KIND_ICON: Record<InteractionKind, IconName> = { conflict: 'alert', timing: 'clock', food: 'utensils', avoid: 'ban' }
const KIND_COLOR: Record<InteractionKind, string> = { conflict: 'var(--magenta)', timing: 'var(--electric)', food: 'var(--amber)', avoid: 'var(--alert)' }
const NOTE_DISCLAIMER = 'Bilgi amaçlı, tıbbi tavsiye değil.'

function InteractionNotes({ name }: { name: string }) {
  const notes = interactionsFor(name)
  if (notes.length === 0) return null
  return (
    <div className="mt-2 space-y-1" aria-label={`${name} etkileşim notları`}>
      {notes.map((n, i) => (
        <p key={i} className="text-xs leading-snug flex gap-1.5" style={{ color: KIND_COLOR[n.kind] }}>
          <Icon name={KIND_ICON[n.kind]} size={16} /><span className="text-[var(--text-2)]">{n.text} <span className="text-[var(--text-3)]">· {n.source}</span></span>
        </p>
      ))}
      <p className="text-xs text-[var(--text-3)]">{NOTE_DISCLAIMER}</p>
    </div>
  )
}

/** "Sabah 08:00" — 'Fark etmez' ise yalnız saat(ler). */
function whenLabel(advice: Pick<AdviceItem, 'slot' | 'times'>): string {
  const times = advice.times.join(', ')
  if (advice.slot === 'Fark etmez') return times || 'Günün uygun bir saati'
  return times ? `${advice.slot} ${times}` : advice.slot
}

/** Takviye kartındaki "Kullanım önerisi" bloğu. */
function AdviceBlock({ supp, advice, busy, onApply }: { supp: Supplement; advice: AdviceItem; busy: boolean; onApply: () => void }) {
  const meta = TIME_META[advice.slot] ?? OTHER_TIME
  const SlotIcon = meta.icon
  const applied = isAdviceApplied(advice, supp)
  return (
    <div className="sp-advice" data-tone={meta.tone} role="group" aria-label={`${supp.name} kullanım önerisi`}>
      <div className="sp-advice-head">
        <span className="icon-badge icon-badge--sm icon-badge--round" aria-hidden="true"><SlotIcon size={16} strokeWidth={1.75} /></span>
        <span className="sp-advice-kicker">Kullanım önerisi · <span className="num">{whenLabel(advice)}</span></span>
        <span className="sp-advice-tag" data-source={advice.source} title={advice.source === 'ai' ? 'Yapay zekâ önerisi' : 'Genel kural tabanlı öneri'}>
          {advice.source === 'ai' ? 'AI' : 'Kural'}
        </span>
      </div>
      <p className="sp-advice-summary">{advice.summary}</p>
      {advice.why && <p className="sp-advice-why">{advice.why}</p>}
      {(advice.food || advice.spacing.length > 0 || advice.cautions.length > 0) && (
        <ul className="sp-advice-lines">
          {advice.food && (
            <li><Utensils size={16} strokeWidth={1.75} aria-hidden="true" /><span><span className="sr-only">Yemek: </span>{advice.food}</span></li>
          )}
          {advice.spacing.map((line, i) => (
            <li key={`s${i}`}><Timer size={16} strokeWidth={1.75} aria-hidden="true" /><span><span className="sr-only">Zaman ayrımı: </span>{line}</span></li>
          ))}
          {advice.cautions.map((line, i) => (
            <li key={`c${i}`} data-kind="caution"><TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" /><span><span className="sr-only">Dikkat: </span>{line}</span></li>
          ))}
        </ul>
      )}
      {advice.times.length > 0 && (applied ? (
        <p className="sp-advice-applied"><Check size={16} strokeWidth={2} aria-hidden="true" /> Uygulandı · <span className="num">{whenLabel(advice)}</span></p>
      ) : (
        <button type="button" className="sp-advice-apply" onClick={onApply} disabled={busy}
          aria-label={`${supp.name} için ${whenLabel(advice)} saatini uygula`}>
          {busy ? 'Uygulanıyor…' : 'Saati uygula'}
        </button>
      ))}
    </div>
  )
}

const emptyPlan = (form = 'Hap'): DosePlan => ({ parts: [], form, dailyCount: '', dailyAmount: '', dailyUnit: unitsForForm(form)[0] })

export default function SupplementsPage() {
  const [supplements, setSupplements] = useState<Supplement[]>([])
  const medications = useSyncExternalStore(onProfileChange, () => loadProfile().medications, () => '')
  const [name, setName] = useState('')
  const [plan, setPlan] = useState<DosePlan>(emptyPlan())
  const [error, setError] = useState('')
  const [time, setTime] = useState('Sabah')
  const [notes, setNotes] = useState('')
  const [schedule, setSchedule] = useState<string[]>([])
  const [showForm, setShowForm] = useState(false); const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)

  // Kullanım danışmanı: açılışta yalnız önbellek/kurallar (ağ yok); AI isteği butonla.
  const [advice, setAdvice] = useState<Record<string, AdviceItem>>({})
  const [advisorProfile, setAdvisorProfile] = useState<HealthProfile | null | undefined>(undefined)
  const [advisorLoading, setAdvisorLoading] = useState(false)
  const [advisorMode, setAdvisorMode] = useState<'none' | 'ai' | 'ai-cached' | 'rules'>('none')
  const [advisorError, setAdvisorError] = useState('')
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [liveMsg, setLiveMsg] = useState('')

  // Harici ürün ekleme (katalogda olmayan ürün, AI ile etken madde doğrulama)
  const [showExternal, setShowExternal] = useState(false)
  const [extName, setExtName] = useState('')
  const [extIngredient, setExtIngredient] = useState('')
  const [extAmount, setExtAmount] = useState('')
  const [extLoading, setExtLoading] = useState(false)
  const [extError, setExtError] = useState('')
  const [extResult, setExtResult] = useState<VerifiedIngredient[] | null>(null)

  const runVerify = async () => {
    if (!extName.trim() || !extIngredient.trim()) { setExtError('Ürün adı ve etken maddeyi yaz.'); return }
    setExtLoading(true); setExtError(''); setExtResult(null)
    try { setExtResult(await verifyIngredient(extName.trim(), extIngredient.trim())) }
    catch (e) { setExtError(e instanceof Error ? e.message : 'Doğrulama başarısız.') }
    finally { setExtLoading(false) }
  }

  const addExternal = async () => {
    const part = extResult?.[0]
    if (!part || !extName.trim()) { setExtError('Önce etken maddeyi doğrula.'); return }
    const amount = extAmount.trim()
    if (!amount) { setExtError('Günlük miktarı yaz (örn. 400).'); return }
    setExtLoading(true); setExtError('')
    try {
      const plan: DosePlan = { parts: [{ label: part.name, amount, unit: 'mg' }], form: 'Hap', dailyCount: '', dailyAmount: '', dailyUnit: 'adet' }
      const ok = await createSupplement({ name: extName.trim(), dosage: dailyIntakeSummary(plan), frequency: 'Günlük toplam', time_of_day: 'Sabah', notes: '', schedule: [], dose_plan: plan })
      if (!ok) throw new Error('Ürün kaydedilemedi.')
      setShowExternal(false); setExtName(''); setExtIngredient(''); setExtAmount(''); setExtResult(null)
      await fetchSupplements()
    } catch (e) { setExtError(e instanceof Error ? e.message : 'Eklenemedi.') }
    finally { setExtLoading(false) }
  }

  // Yeni form açılırken ayarlardaki güncel varsayılanlar; açık formdaki değişiklikleri ezmez.
  const prefs: Preferences = usePreferences()
  const suppPrefs = prefs?.supplements
  const toggleForm = () => {
    const next = !showForm
    setShowForm(next)
    if (!next) return
    const form: string = FORMS.includes(suppPrefs?.defaultForm ?? '') ? suppPrefs.defaultForm : 'Hap'
    setPlan(emptyPlan(form)); setSchedule([])
    if (suppPrefs?.defaultTime && TIMES.includes(suppPrefs.defaultTime)) setTime(suppPrefs.defaultTime)
    setError('')
  }

  const suggestions = useMemo(() => suggest(name, 7), [name])
  const picked = useMemo(() => findEntry(name), [name])

  // Liste her yüklendiğinde önbellek/kural önerileri de tazelenir (ağ isteği yok; AI butonla).
  const fetchSupplements = () =>
    listSupplements()
      .then(list => {
        setSupplements(list)
        if (list.length > 0) void loadAdvice({ cacheOnly: true }, false)
      })
      .catch(() => setSupplements([]))

  // Yalnız ilk açılışta yükle; fetchSupplements her render yeniden tanımlanır (bilerek bağımlılık değil).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchSupplements() }, [])

  const loadAdvice = async (options: UsageAdviceOptions, manual: boolean) => {
    if (manual) { setAdvisorLoading(true); setAdvisorError('') }
    try {
      const r = await getUsageAdvice(options)
      setAdvice(adviceForSupplementsMap(r.items))
      setAdvisorProfile(r.profile)
      setAdvisorMode(r.items.length === 0 ? 'none' : r.fallback ? 'rules' : r.cached ? 'ai-cached' : 'ai')
      if (manual) setAdvisorError(r.error ?? '')
    } catch (e) {
      if (manual) setAdvisorError(e instanceof Error ? e.message : 'Öneriler alınamadı')
    } finally {
      if (manual) setAdvisorLoading(false)
    }
  }

  const hasAiAdvice = advisorMode === 'ai' || advisorMode === 'ai-cached'
  const requestAdvice = () => loadAdvice(hasAiAdvice ? { refresh: true } : {}, true)

  const runApply = async (supp: Supplement, item: AdviceItem) => {
    setApplyingId(supp.id); setLiveMsg('')
    try {
      const ok = await applyAdvice(supp.id, item)
      if (!ok) { setLiveMsg(`${supp.name} için saat uygulanamadı, tekrar dene.`); return }
      setLiveMsg(`Uygulandı: ${supp.name} · ${whenLabel(item)}`)
      await fetchSupplements()
    } finally { setApplyingId(null) }
  }

  const chips = profileChips(advisorProfile ?? null)
  const advisorStatus = advisorLoading
    ? 'Öneriler hazırlanıyor…'
    : advisorError
      ? `AI'ya ulaşılamadı (${advisorError}). Genel kurallar gösteriliyor; tekrar deneyebilirsin.`
      : advisorMode === 'ai' ? 'AI önerileri hazır. Kartlardaki "Saati uygula" ile planına yazabilirsin.'
      : advisorMode === 'ai-cached' ? 'AI önerileri son 24 saat içinde hazırlandı.'
      : advisorMode === 'rules' ? 'Genel kurallar gösteriliyor. Kişisel AI önerileri için "Önerileri al".'
      : ''

  const applySuggestion = (s: CatalogEntry) => {
    setName(s.name)
    setOpen(false)
    // Etken maddeyi otomatik doldur — katalog seçimi zaten etken madde bazlı,
    // kullanıcı aynı ismi "Ürün içeriği"nde bir daha yazmasın. Sadece miktarı girer.
    setPlan(p => {
      const hasContent = p.parts.some(part => part.label.trim() !== '' || part.amount.trim() !== '')
      if (hasContent) return p
      return { ...p, parts: [{ ...emptyPart(), label: s.name }] }
    })
  }

  const addSupplement = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanPlan: DosePlan = { ...plan, parts: plan.parts.filter(p => p.amount.trim() !== '' || p.label.trim() !== '') }
    const validation = validateDose(cleanPlan)
    if (!name.trim() || validation) { setError(validation || 'Ürün adını gir.'); return }
    setError(''); setLoading(true)
    try {
      const ok = await createSupplement({ name, dosage: dailyIntakeSummary(cleanPlan), frequency: 'Günlük toplam', time_of_day: time, notes, schedule, dose_plan: cleanPlan })
      if (!ok) throw new Error('Ürün kaydedilemedi. Tekrar deneyin.')
      setName(''); setPlan(emptyPlan()); setNotes(''); setSchedule([]); setShowForm(false)
      await fetchSupplements()
    } catch (e) { setError(e instanceof Error ? e.message : 'Kayıt başarısız.') }
    finally { setLoading(false) }
  }

  const deleteSupplement = async (id: string) => {
    await deleteRow(id)
    await fetchSupplements()
  }


  const groupedByTime = supplements.reduce((acc, s) => {
    const t = s.time_of_day || 'Diğer'
    ;(acc[t] ??= []).push(s)
    return acc
  }, {} as Record<string, Supplement[]>)
  // Gün sırası Bugün ekranıyla aynı: Sabah → Öğle → Akşam → Gece; diğerleri sonda.
  const timeRank = (t: string) => { const i = TIMES.indexOf(t); return i === -1 ? TIMES.length : i }
  const orderedGroups = Object.entries(groupedByTime).sort(([a], [b]) => timeRank(a) - timeRank(b))

  const inputCls = 'dose-input'

  return (
    <div className="sp-page">
      <div className="sp-head">
        <div className="sp-head-text">
          <h2 className="sp-title">Takviyelerim</h2>
          <p className="sp-sub">
            <span className="num">{supplements.length}</span> envanter · <span className="num">{catalogSize()}</span> katalog kaydı
          </p>
        </div>
        <div className="sp-head-actions">
          <button type="button" onClick={() => { setShowExternal(v => !v); setShowForm(false) }}
            className="sp-pill" aria-pressed={showExternal}>
            Harici ürün
          </button>
          <button type="button" onClick={toggleForm} className="sp-add" aria-expanded={showForm}
            aria-label={showForm ? 'Ekleme formunu kapat' : 'Takviye ekle'}>
            {showForm ? <X size={20} strokeWidth={2} aria-hidden="true" /> : <Plus size={22} strokeWidth={2} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* ── Ekleme formu ── */}
      {showForm && (
        <form onSubmit={addSupplement} className="supplement-form p-4 space-y-4 mb-6 animate-fade-in">
          <div className="relative">
            <input
              value={name}
              onChange={e => { setName(e.target.value); setOpen(true) }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 160)}
              placeholder="Takviye adı yaz — örn: m, mag, demir…"
              className={inputCls}
              autoComplete="off"
              role="combobox"
              aria-expanded={open && suggestions.length > 0}
              aria-controls="catalog-suggest"
              autoFocus
            />
            {open && suggestions.length > 0 && (
              <ul id="catalog-suggest" className="sp-suggest">
                {suggestions.map(s => (
                  <li key={s.name}>
                    <button
                      type="button"
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => applySuggestion(s)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[var(--overlay)] transition-colors"
                    >
                      <CategoryMark category={s.category} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-[var(--text)] truncate">{s.name}</span>
                        <span className="block text-xs text-[var(--text-3)] truncate">
                          {s.category}{s.dailyRef ? ` · DSÖ ${s.dailyRef}` : ''}
                        </span>
                      </span>
                      <span className="chip shrink-0">Katalog</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* seçilen kaydın kanıt notu — kullanıcı ne yazdığını bilsin */}
          {picked && (
            <p className="text-xs text-[var(--text-2)]">
              Katalogdan seçildi.{picked.dailyRef ? <span> DSÖ günlük referans: <span className="text-[var(--amber)]">{picked.dailyRef}</span>.</span> : null} Dozu kendi ürün etiketinden gir.
            </p>
          )}
          {name.trim() && <InteractionNotes name={name} />}

          <DoseEditor plan={plan} onChange={setPlan} />
          <div className="dose-section">
            <ThemeSelect label="Kullanım zamanı" value={time} options={TIMES} onChange={setTime} />
            <ScheduleEditor value={schedule} onChange={setSchedule} />
            <label className="block mt-3"><span className="field-label">Not (isteğe bağlı)</span>
              <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Kendi notun" className="dose-input" />
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-[var(--primary-strong)]">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="flex-1 py-3 text-sm text-[var(--text-3)] hover:text-[var(--text)] transition-colors">İptal</button>
            <button type="submit" disabled={loading || !name.trim()}
              className="btn btn-primary flex-1 disabled:opacity-40">
              {loading ? '…' : 'Envantere ekle'}
            </button>
          </div>
        </form>
      )}
      {showForm && <UsageDisclosure />}

      {/* ── Harici ürün ekleme (katalogda olmayan, AI doğrulamalı) ── */}
      {showExternal && (
        <form onSubmit={e => { e.preventDefault(); addExternal() }} className="supplement-form p-4 space-y-4 mb-6 animate-fade-in">
          <label className="block"><span className="field-label">Ürün adı</span>
            <input value={extName} onChange={e => setExtName(e.target.value)} placeholder="Katalogda olmayan ürün — örn: XYZ Magnezyum Kompleksi" className="dose-input" />
          </label>
          <label className="block"><span className="field-label">Etken madde(ler)</span>
            <input value={extIngredient} onChange={e => setExtIngredient(e.target.value)} placeholder="Örn: magnezyum bisglisinat 200 mg" className="dose-input" />
          </label>
          {extResult ? (
            <div className="sp-verify">
              <p className="text-xs text-[var(--text-3)] mb-2">Yapay zekâ doğrulaması:</p>
              {extResult.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-sm text-[var(--text)] font-medium">{r.name}</span>
                  <span className="text-xs text-[var(--text-3)]">{r.category} · {r.grade}</span>
                  {r.dailyRef ? <span className="text-xs text-[var(--amber)]">DSÖ {r.dailyRef}</span> : null}
                </div>
              ))}
              <label className="block mt-3"><span className="field-label">Günlük miktar (mg)</span>
                <input value={extAmount} onChange={e => setExtAmount(e.target.value)} inputMode="decimal" placeholder="örn. 400" className="dose-input" />
              </label>
            </div>
          ) : (
            <button type="button" onClick={runVerify} disabled={extLoading}
              className="btn btn-secondary w-full">
              {extLoading ? 'Doğrulanıyor…' : 'Yapay zekâ ile doğrula'}
            </button>
          )}
          {extError && <p role="alert" className="text-sm text-[var(--primary-strong)]">{extError}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowExternal(false)} className="flex-1 py-3 text-sm text-[var(--text-3)] hover:text-[var(--text)] transition-colors">İptal</button>
            {extResult && (
              <button type="submit" disabled={extLoading} className="btn btn-primary flex-1">
                {extLoading ? '…' : 'Envantere ekle'}
              </button>
            )}
          </div>
        </form>
      )}

      {/* ── Zaman grupları ── */}
      {supplements.length > 0 && (
        <section className="sp-advisor" aria-labelledby="sp-advisor-title" aria-busy={advisorLoading}>
          <div className="sp-advisor-head">
            <span className="icon-badge" data-tone="primary" aria-hidden="true"><Sparkles size={20} strokeWidth={1.75} /></span>
            <div className="sp-advisor-text">
              <h3 id="sp-advisor-title" className="sp-advisor-title">Kullanım danışmanı</h3>
              <p className="sp-advisor-sub">Yaş, kilo, boy ve cinsiyetine göre kişisel kullanım önerileri — genel bilgi, tıbbi tavsiye değil.</p>
            </div>
            <button type="button" className="sp-advisor-btn" onClick={requestAdvice} disabled={advisorLoading}>
              {hasAiAdvice ? <RefreshCw size={16} strokeWidth={2} aria-hidden="true" /> : <Sparkles size={16} strokeWidth={2} aria-hidden="true" />}
              {advisorLoading ? 'Hazırlanıyor…' : advisorError ? 'Tekrar dene' : hasAiAdvice ? 'Yenile' : 'Önerileri al'}
            </button>
          </div>
          {advisorProfile === null ? (
            <p className="sp-advisor-note">AI profilinle çalışmıyor — öneriler genel kalır. <Link href="/profile" className="sp-advisor-link">Profil&apos;den izin ver</Link></p>
          ) : advisorProfile && chips.length === 0 ? (
            <p className="sp-advisor-note">Profilinde yaş, boy, kilo veya cinsiyet yok. <Link href="/profile" className="sp-advisor-link">Profili tamamla</Link></p>
          ) : chips.length > 0 ? (
            <ul className="sp-advisor-chips" aria-label="Önerilerde kullanılan profil bilgileri">
              {chips.map(c => <li key={c} className="sp-chip num">{c}</li>)}
            </ul>
          ) : null}
          {advisorLoading && (
            <div className="sp-advisor-skel" aria-hidden="true"><span /><span /><span /></div>
          )}
          <p className="sp-advisor-status" data-error={advisorError ? 'true' : undefined} aria-live="polite">{advisorStatus}</p>
        </section>
      )}
      <p className="sr-only" aria-live="polite">{liveMsg}</p>

      {supplements.length > 0 && <InteractionPanel supplements={supplements.map(s => ({ name: s.name, dosage: s.dosage }))} medications={medications} />}
      {orderedGroups.map(([timeGroup, items]) => {
        const meta = TIME_META[timeGroup] ?? OTHER_TIME
        const TimeIcon = meta.icon
        return (
          <section key={timeGroup} className="sp-group" data-tone={meta.tone} aria-label={timeGroup}>
            <h3 className="sp-group-head">
              <span className="icon-badge icon-badge--sm icon-badge--round" aria-hidden="true"><TimeIcon size={16} strokeWidth={1.75} /></span>
              <span>{timeGroup}</span>
              <span className="sp-group-count num">{items.length}</span>
            </h3>
            <div className="sp-list">
              {items.map(s => (
                <div key={s.id} className="sp-card animate-fade-in" data-has-advice={advice[s.id] ? 'true' : undefined}>
                  <CategoryMark category={findEntry(s.name)?.category} />
                  <div className="sp-card-main">
                    <p className="sp-card-name">{s.name}</p>
                    <div className="sp-chips">
                      {s.dosage && <span className="sp-chip">{s.dosage}</span>}
                      {s.frequency && <span className="sp-chip">{s.frequency}</span>}
                      {s.schedule.length > 0 && <span className="sp-chip num"><Icon name="clock" size={16} /> {s.schedule.join(', ')}</span>}
                    </div>
                    <InteractionNotes name={s.name} />
                    {advice[s.id] && (
                      <AdviceBlock supp={s} advice={advice[s.id]} busy={applyingId === s.id} onApply={() => runApply(s, advice[s.id])} />
                    )}
                  </div>
                  <button type="button" onClick={() => deleteSupplement(s.id)} aria-label={`${s.name} çıkar`}
                    className="sp-remove"><Icon name="close" size={20} /></button>
                </div>
              ))}
            </div>
          </section>
        )
      })}

      {supplements.length === 0 && !showForm && (
        <div className="sp-empty">
          <span className="icon-badge" data-tone="primary" aria-hidden="true"><Icon name="pill" size={24} /></span>
          <p className="sp-empty-title">Envanter boş</p>
          <p className="sp-empty-sub">+ ile ekle — isim yazınca katalogdan öneri gelir</p>
        </div>
      )}
    </div>
  )
}
