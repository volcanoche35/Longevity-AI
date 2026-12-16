'use client'

/**
 * Bugün ekranı (v3) — "yaşayan" hero kartı: tarih + saate göre selam + tek satır özet
 * ("alındı · sıradaki: 21:30"), sağda ilerleme halkası ("2/4"); arka planda three.js
 * aura (yalnız istemcide, dinamik yüklenir; WebGL yoksa token'lı CSS degradesi kalır).
 * Renk kodlu saat grupları varsayılan KAPALI gelir (sakin açılış), açılan grup
 * hatırlanır. Ruh hali kartı; tahlil ve performans yalnız veri varsa kart, yoksa tek
 * satır bağlantı. Kartlarda işaretçi ışığı (--mx/--my, yalnız fare).
 *
 * Veri dürüstlüğü kuralları:
 *  - Uydurma laboratuvar sonucu, sağlık skoru, "kanıt derecesi" YOK.
 *  - Özet sayıları gerçek envanterden ve kullanıcının bugünkü işaretlerinden
 *    türetilir (src/lib/today.ts, scripts/test-today.cjs).
 *  - "Alındı" işaretleri kullanıcının kendi tıklamasıdır, sağlık önerisi değil;
 *    yerel gün bazında saklanır. Canlı modda (isRemoteMode) Supabase'e, demo/yerel
 *    modda bu cihaza yazılır; kullanıcıya gösterilen cümle storageNotice()'tan gelir.
 *
 * Yerel veri, React'in kendi abonelik API'siyle (useSyncExternalStore) okunur:
 * sunucu render'ı boş profil döner, istemci cihazdaki gerçek kaydı gösterir.
 */

import Link from 'next/link'
import dynamic from 'next/dynamic'
import ProfileEditor from '@/components/profile-editor'
import { DAY_MARKS_KEY as MARKS_KEY, localDayKey, readMarks, readMarksAsync, toggleDayMark, toggleDayMarkAsync } from '@/lib/daymarks'
import { isRemoteMode } from '@/lib/supabase'
import { storageNotice } from '@/lib/storage-notice'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  COLLAPSED_STORAGE_KEY,
  formatToday,
  greeting,
  isGroupCollapsed,
  readCollapsed,
  rowTime,
  summarizeToday,
  todaySummaryLine,
  toggleCollapsed,
  toneForHour,
  type CollapsedMap,
} from '@/lib/today'
import { Check, ChevronDown, Clock3, Ellipsis, Moon, Smile, Sun, SunMedium, Sunset, type LucideIcon } from 'lucide-react'
import SupplementSheet from '@/components/supplement-sheet'
import ReportDownload from '@/components/report-download'
import LabsHomeCard from '@/components/labs-home-card'
import PerformancePanel from '@/components/performance-panel'
import { usePreferences } from '@/lib/preferences'
import '@/components/mobile-app.css'
import '@/components/dashboard-v3.css'
import { listSupplements, onDemoChange, type ClientSupplement } from '@/lib/data'
import { onStorageKey, readRaw, writeRaw } from '@/lib/local-store'
import { deleteWellnessDayAsync, loadWellnessAsync, saveWellnessAsync, subscribeWellness, type WellnessEntry } from '@/lib/wellness'
import {
  EMPTY_PROFILE,
  PROFILE_STORAGE_KEY,
  loadProfile,
  loadProfileAsync,
  onProfileChange,
  type LocalProfile,
} from '@/lib/profile'

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true'

/* three.js aura yalnız istemcide ve yalnız bu ekranda yüklenir (ilk bundle'a girmez). */
const HeroAura = dynamic(() => import('@/components/three/hero-aura'), { ssr: false })

/** Kullanıcının kendi "aldım" işaretleri — cihazda, gün bazında. */

const TIME_ORDER: Record<string, number> = { Sabah: 0, Öğle: 1, Akşam: 2, Gece: 3 }

const EMPTY_IDS: string[] = []
const SLICES = ['Sabah', 'Öğle', 'Akşam', 'Gece'] as const

const nowMinutes = () => {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

/* ── cihaz durumu: React dışı store'lar için kararlı anlık görüntüler ── */

const noopSubscribe = () => () => {}

let profileRawCache: string | null | undefined
let profileCache: LocalProfile = { ...EMPTY_PROFILE }

function profileSnapshot(): LocalProfile {
  const raw = readRaw(PROFILE_STORAGE_KEY).raw
  if (raw === profileRawCache) return profileCache
  profileRawCache = raw
  profileCache = loadProfile()
  return profileCache
}

const marksListeners = new Set<() => void>()
let marksCacheKey = ''
let marksCache: string[] = EMPTY_IDS

function subscribeMarks(callback: () => void): () => void {
  marksListeners.add(callback)
  const offStorage = onStorageKey(MARKS_KEY, callback)
  return () => {
    marksListeners.delete(callback)
    offStorage()
  }
}

function marksSnapshot(): string[] {
  const raw = readRaw(MARKS_KEY).raw ?? ''
  const key = `${localDayKey()}|${raw}`
  if (key === marksCacheKey) return marksCache
  marksCacheKey = key
  marksCache = readMarks()[localDayKey()] ?? EMPTY_IDS
  return marksCache
}

function notifyMarks(): void {
  marksListeners.forEach(listener => listener())
}

/* ── saat grupları: varsayılan kapalı; kullanıcının açtığı grup { Sabah: false } olarak hatırlanır ── */
const collapsedListeners = new Set<() => void>()
let collapsedRawCache: string | null | undefined
let collapsedCache: CollapsedMap = readCollapsed(null)
const SERVER_COLLAPSED: CollapsedMap = readCollapsed(null)

function subscribeCollapsed(callback: () => void): () => void {
  collapsedListeners.add(callback)
  const offStorage = onStorageKey(COLLAPSED_STORAGE_KEY, callback)
  return () => {
    collapsedListeners.delete(callback)
    offStorage()
  }
}

function collapsedSnapshot(): CollapsedMap {
  const raw = readRaw(COLLAPSED_STORAGE_KEY).raw
  if (raw === collapsedRawCache) return collapsedCache
  collapsedRawCache = raw
  collapsedCache = readCollapsed(raw)
  return collapsedCache
}

function toggleGroup(name: string): void {
  try {
    writeRaw(COLLAPSED_STORAGE_KEY, JSON.stringify(toggleCollapsed(collapsedSnapshot(), name)))
  } catch {
    // Depolama kapalıysa katlama yalnız bu oturumda geçerli olur (ham değer değişmedi →
    // collapsedSnapshot bellekteki haritayı döndürmeye devam eder).
    collapsedCache = toggleCollapsed(collapsedCache, name)
  }
  collapsedListeners.forEach(listener => listener())
}

/** Saat dilimi → ikon + renk ailesi (globals.css --t-*). */
const SLICE_META: Record<string, { icon: LucideIcon; tone: string }> = {
  Sabah: { icon: Sun, tone: 'morning' },
  Öğle: { icon: SunMedium, tone: 'midday' },
  Akşam: { icon: Sunset, tone: 'evening' },
  Gece: { icon: Moon, tone: 'night' },
  Diğer: { icon: Clock3, tone: 'other' },
}

/* Seçili ruh hali yumuşak tonla boyanır (globals.css data-tone); emoji yok, sayı + etiket. */
const MOODS = [
  { value: 1, label: 'Çok yorgun', tone: 'alert' },
  { value: 2, label: 'Düşük', tone: 'morning' },
  { value: 3, label: 'Orta', tone: 'midday' },
  { value: 4, label: 'İyi', tone: 'primary' },
  { value: 5, label: 'Harika', tone: 'evening' },
] as const

/* İlerleme halkası geometrisi (76px, çizgi 7) */
const RING_DIM = 76
const RING_STROKE = 7
const RING_R = (RING_DIM - RING_STROKE) / 2
const RING_C = 2 * Math.PI * RING_R

const currentHour = () => new Date().getHours()

/* ── kart işaretçi ışığı: --mx/--my yüzde olarak karta yazılır (yalnız fare) ── */
function useCardSpotlight() {
  const last = useRef<HTMLElement | null>(null)
  const reset = useCallback(() => {
    last.current?.style.removeProperty('--mx')
    last.current?.style.removeProperty('--my')
    last.current = null
  }, [])
  const onPointerMove = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return
    const card = (event.target as Element).closest<HTMLElement>('.dv-card')
    if (card !== last.current) reset()
    if (!card) return
    const rect = card.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    card.style.setProperty('--mx', `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`)
    card.style.setProperty('--my', `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`)
    last.current = card
  }, [reset])
  return { onPointerMove, onPointerLeave: reset }
}

const subscribeDay = (callback: () => void) => {
  const timer = window.setInterval(callback, 60_000)
  window.addEventListener('focus', callback)
  document.addEventListener('visibilitychange', callback)
  return () => {
    window.clearInterval(timer)
    window.removeEventListener('focus', callback)
    document.removeEventListener('visibilitychange', callback)
  }
}

export default function DashboardPage() {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const remote = isRemoteMode()
  const localProfile = useSyncExternalStore(onProfileChange, profileSnapshot, () => EMPTY_PROFILE)
  const localTaken = useSyncExternalStore(subscribeMarks, marksSnapshot, () => EMPTY_IDS)
  const [remoteProfile, setRemoteProfile] = useState<LocalProfile | null>(null)
  const [remoteTaken, setRemoteTaken] = useState<string[]>(EMPTY_IDS)
  const profile = remote ? (remoteProfile ?? EMPTY_PROFILE) : localProfile
  const taken = remote ? remoteTaken : localTaken
  const reloadRemoteMarks = useCallback(() => {
    readMarksAsync().then(all => setRemoteTaken(all[localDayKey()] ?? EMPTY_IDS)).catch(() => setRemoteTaken(EMPTY_IDS))
  }, [])
  useEffect(() => {
    if (!remote) return
    let alive = true
    const loadP = () => { loadProfileAsync().then(p => { if (alive) setRemoteProfile(p) }).catch(() => { if (alive) setRemoteProfile({ ...EMPTY_PROFILE }) }) }
    loadP()
    reloadRemoteMarks()
    const off = onProfileChange(loadP)
    return () => { alive = false; off() }
  }, [remote, reloadRemoteMarks])
  const todayKey = useSyncExternalStore(subscribeDay, localDayKey, () => '')
  const minutes = useSyncExternalStore(subscribeDay, nowMinutes, () => 0)
  const hour = useSyncExternalStore(subscribeDay, currentHour, () => 12)
  const dashboardPrefs = usePreferences().dashboard
  const collapsed = useSyncExternalStore(subscribeCollapsed, collapsedSnapshot, () => SERVER_COLLAPSED)
  const spotlight = useCardSpotlight()

  const [rows, setRows] = useState<ClientSupplement[]>([])
  const [reloadTick, setReloadTick] = useState(0)
  const [sheetRow, setSheetRow] = useState<ClientSupplement | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [listReady, setListReady] = useState(false)
  const [storageError, setStorageError] = useState<string | null>(null)
  const [wellness, setWellness] = useState<WellnessEntry[]>([])
  const [moodError, setMoodError] = useState<string | null>(null)
  const [moodBusy, setMoodBusy] = useState(false)
  const reloadWellness = useCallback(() => {
    loadWellnessAsync().then(setWellness).catch(() => setWellness([]))
  }, [])
  useEffect(() => {
    reloadWellness()
    return subscribeWellness(reloadWellness)
  }, [reloadWellness])
  const todayEntry = todayKey ? wellness.find(entry => entry.day === todayKey) : undefined
  const mood = todayEntry?.energy ?? null
  const pickMood = useCallback(async (value: number) => {
    if (!todayKey || moodBusy) return
    setMoodBusy(true)
    setMoodError(null)
    try {
      // Aynı gün kaydı bütün satırı yazar: uyku/sindirim/not korunsun diye mevcut değerlerle birleştir.
      const current = (await loadWellnessAsync()).find(entry => entry.day === todayKey)
      const clearing = current?.energy === value
      const { energy: _energy, ...rest } = current ?? { day: todayKey }
      void _energy
      const hasOthers = rest.sleep !== undefined || rest.digestion !== undefined || rest.note !== undefined
      if (clearing && !hasOthers) {
        const res = await deleteWellnessDayAsync(todayKey)
        if (!res.ok) setMoodError(res.error)
      } else {
        const res = await saveWellnessAsync(clearing ? { ...rest, day: todayKey } : { ...rest, day: todayKey, energy: value })
        if (!res.ok) setMoodError(res.errors[0] ?? 'Kaydedilemedi.')
      }
    } catch (error) {
      setMoodError(error instanceof Error ? error.message : 'Kaydedilemedi.')
    } finally {
      setMoodBusy(false)
      reloadWellness()
    }
  }, [todayKey, moodBusy, reloadWellness])

  /* ── envanter: demo değişimlerini dinle, hata durumunu gizleme ── */
  useEffect(() => {
    let alive = true
    const load = () => {
      listSupplements()
        .then(next => {
          if (!alive) return
          setRows(next)
          setListError(null)
        })
        .catch((error: unknown) => {
          if (!alive) return
          setRows([])
          setListError(error instanceof Error ? error.message : 'Takviyeler yüklenemedi.')
        })
        .finally(() => {
          if (alive) setListReady(true)
        })
    }
    load()
    const off = onDemoChange(load)
    return () => {
      alive = false
      off()
    }
  }, [reloadTick])

  const toggleTaken = useCallback(
    (id: string) => {
      if (isRemoteMode()) {
        // İyimser (optimistic) güncelleme: işareti HEMEN çevir, ağı arka planda bekle.
        // (Önceki hâl: ağ bitene kadar hiçbir şey değişmiyor, sonra tam liste yeniden çekiliyordu → gecikme.)
        const wasTaken = taken.includes(id)
        setRemoteTaken(prev => (wasTaken ? prev.filter(x => x !== id) : [...prev, id]))
        setStorageError(null)
        toggleDayMarkAsync(id)
          .then(ok => {
            if (!ok) {
              setRemoteTaken(prev => (wasTaken ? [...prev, id] : prev.filter(x => x !== id)))
              setStorageError('İşaret kaydedilemedi.')
            }
          })
          .catch(() => {
            setRemoteTaken(prev => (wasTaken ? [...prev, id] : prev.filter(x => x !== id)))
            setStorageError('İşaret kaydedilemedi.')
          })
        return
      }
      try {
        toggleDayMark(id)
        setStorageError(null)
        notifyMarks()
      } catch (error) {
        setStorageError(error instanceof Error ? error.message : 'İşaret cihaza kaydedilemedi.')
      }
    },
    [taken],
  )

  /* ── türetilmiş gerçek sayılar ── */
  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const left = TIME_ORDER[a.time_of_day] ?? 9
      const right = TIME_ORDER[b.time_of_day] ?? 9
      return left - right
    })
  }, [rows])

  const summary = useMemo(() => summarizeToday(sortedRows, taken, minutes), [sortedRows, taken, minutes])
  const summaryLine = todaySummaryLine(summary)

  /* saat grupları: Sabah → Öğle → Akşam → Gece → Diğer; başlık her grupta bir kez */
  const groups = useMemo(() => {
    const list = [...SLICES, 'Diğer'].map(name => ({
      name,
      rows: sortedRows.filter(r => (SLICES as readonly string[]).includes(r.time_of_day) ? r.time_of_day === name : name === 'Diğer'),
    })).filter(g => g.rows.length > 0)
    return list.map(g => ({ ...g, taken: g.rows.filter(r => taken.includes(r.id)).length }))
  }, [sortedRows, taken])

  const renderRow = (row: ClientSupplement) => {
    const isTaken = taken.includes(row.id)
    const time = rowTime(row)
    const sub = [row.dosage, row.frequency].filter(Boolean).join(' · ')
    return (
      <li key={row.id} className={`tl-row${isTaken ? ' is-taken' : ''}`}>
        {time
          ? <time className="tl-time num" dateTime={time}>{time}</time>
          : <span className="tl-time num" aria-hidden="true">—</span>}
        <span className="tl-main">
          <span className="tl-name">{row.name}</span>
          {sub && <span className="tl-sub">{sub}</span>}
        </span>
        <button
          type="button"
          className="tl-check"
          aria-pressed={isTaken}
          aria-label={`${isTaken ? 'Geri al' : 'Aldım'}: ${row.name}`}
          onClick={() => toggleTaken(row.id)}
        >
          <span className="tl-dot" aria-hidden="true">
            <Check size={18} strokeWidth={2.4} />
          </span>
        </button>
        <button
          type="button"
          className="row-more"
          aria-haspopup="menu"
          aria-label={`${row.name} için işlemler`}
          onClick={() => setSheetRow(row)}
        >
          <Ellipsis size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </li>
    )
  }

  const emptyInventory = listReady && sortedRows.length === 0
  const today = todayKey ? formatToday(new Date(`${todayKey}T12:00:00`)) : ''
  const showPerformance = dashboardPrefs.showPerformance !== false
  const heroTone = toneForHour(hour)

  if (!mounted) return <div className="p-4" aria-busy="true">Bugün yükleniyor…</div>
  if (remote && remoteProfile === null) return <div className="p-4" aria-busy="true">Bugün yükleniyor…</div>
  if (!profile.onboardingComplete) return <ProfileEditor welcome />

  return (
    <div className="dv-shell" {...spotlight}>
      <header className="dv-head">
        <div className="dv-hero" data-tone={heroTone}>
          <HeroAura tone={heroTone} percent={summary.percent} />
          <span className="dv-hero-veil" aria-hidden="true" />
          <div className="dv-hero-body">
            <div className="dv-hello">
              <p className="dv-date">{today}</p>
              <h1 className="dv-title">{greeting(hour, profile.displayName)}</h1>
              {summary.total > 0 && (
                <p className="dv-summary">
                  <span className="dv-summary-dot" aria-hidden="true" />
                  <span className="num">{summaryLine}</span>
                </p>
              )}
            </div>
            {summary.total > 0 && (
              <div className="dv-ring-wrap">
                <div
                  className="dv-ring"
                  role="progressbar"
                  aria-label="Bugün alınanlar"
                  aria-valuemin={0}
                  aria-valuemax={summary.total}
                  aria-valuenow={summary.taken}
                  aria-valuetext={summaryLine}
                >
                  <svg width={RING_DIM} height={RING_DIM} viewBox={`0 0 ${RING_DIM} ${RING_DIM}`} aria-hidden="true">
                    <circle className="dv-ring-track" cx={RING_DIM / 2} cy={RING_DIM / 2} r={RING_R} strokeWidth={RING_STROKE} fill="none" />
                    <circle
                      className="dv-ring-fill"
                      cx={RING_DIM / 2}
                      cy={RING_DIM / 2}
                      r={RING_R}
                      strokeWidth={RING_STROKE}
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={RING_C}
                      strokeDashoffset={RING_C * (1 - summary.percent / 100)}
                      transform={`rotate(-90 ${RING_DIM / 2} ${RING_DIM / 2})`}
                    />
                  </svg>
                  <span className="dv-ring-num num" aria-hidden="true">{summary.taken}/{summary.total}</span>
                </div>
                <span className="dv-ring-cap" aria-hidden="true">Bugünkü plan</span>
              </div>
            )}
          </div>
        </div>
        {DEMO_MODE && <span className="dv-demo">{storageNotice('demo')}</span>}
      </header>

      <section className="dv-today" aria-label="Bugünkü plan">
        {listError && <p className="dv-alert" role="alert">{listError}</p>}

        {emptyInventory && !listError && (
          <p className="dv-line">
            <Link href="/supplements" className="dv-link">Takviye ekle <span aria-hidden="true">→</span></Link>
            <span>Bugünkü planın burada saat sırasıyla görünür.</span>
          </p>
        )}

        {groups.map(g => {
          const meta = SLICE_META[g.name] ?? SLICE_META.Diğer
          const SliceIcon = meta.icon
          const open = !isGroupCollapsed(collapsed, g.name)
          const listId = `tl-list-${meta.tone}`
          return (
            <section key={g.name} className="tl-group" data-tone={meta.tone} aria-labelledby={`tl-${meta.tone}`}>
              <h2 className="tl-head">
                <button
                  type="button"
                  id={`tl-${meta.tone}`}
                  className="tl-toggle"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() => toggleGroup(g.name)}
                >
                  <span className="tl-badge" aria-hidden="true"><SliceIcon size={18} strokeWidth={1.75} /></span>
                  <span className="tl-label">{g.name}</span>
                  <span className="tl-count num" aria-label={`${g.taken} / ${g.rows.length} alındı`}>{g.taken}/{g.rows.length}</span>
                  <ChevronDown className="tl-chev" size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </h2>
              <ul id={listId} className="tl-list" hidden={!open}>{g.rows.map(renderRow)}</ul>
            </section>
          )
        })}

        {storageError && <p className="dv-alert" role="alert">{storageError}</p>}
      </section>

      {sheetRow && (
        <SupplementSheet
          key={sheetRow.id}
          row={sheetRow}
          onClose={() => setSheetRow(null)}
          onChanged={() => { setReloadTick(t => t + 1); reloadRemoteMarks() }}
        />
      )}

      <section className="dv-card mood-card" aria-labelledby="mood-title">
        <div className="dv-card-head">
          <span className="icon-badge" data-tone="evening" aria-hidden="true"><Smile size={20} strokeWidth={1.75} /></span>
          <div className="dv-card-heading">
            <h2 id="mood-title" className="dv-card-title">Bugün nasıl hissediyorsun?</h2>
            <p className="dv-card-sub">1 çok yorgun · 5 harika</p>
          </div>
        </div>
        <div className="mood-chips" role="group" aria-labelledby="mood-title">
          {MOODS.map(m => (
            <button
              key={m.value}
              type="button"
              className={`mood-chip${mood === m.value ? ' is-on' : ''}`}
              data-tone={m.tone}
              aria-pressed={mood === m.value}
              aria-label={`${m.label} (${m.value}/5)`}
              disabled={moodBusy || !todayKey}
              onClick={() => pickMood(m.value)}
            >
              <span className="num" aria-hidden="true">{m.value}</span>
            </button>
          ))}
        </div>
        <p className="mood-status" aria-live="polite">{mood ? `Bugün: ${MOODS[mood - 1].label}` : ''}</p>
        {moodError && <p className="dv-alert" role="alert">{moodError}</p>}
      </section>

      <LabsHomeCard />

      {showPerformance && (wellness.length > 0
        ? <PerformancePanel />
        : (
          <p className="dv-line">
            <Link href="/tracking" className="dv-link">Günlüğüm <span aria-hidden="true">→</span></Link>
            <span>Performans grafiği birkaç günlük kayıttan sonra görünür.</span>
          </p>
        ))}

      <footer className="dv-foot">
        <ReportDownload />
        <Link href="/information" className="dv-datalink">Verilerin nerede?</Link>
      </footer>
    </div>
  )
}
