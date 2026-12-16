/**
 * KULLANIM DANIŞMANI — saf (pure) katman; sunucu ve istemcide ORTAK.
 *
 * Kurallar:
 *  - DOM, localStorage veya ağ erişimi YOK; yalnızca veri dönüşümü.
 *  - AI çıktısı GÜVENİLMEYEN veridir: `parseAdviceResponse` bilinmeyen id'leri
 *    atar, gün dilimini izinli kümeye indirger, saatleri doğrular, metinleri kırpar.
 *  - Kural tabanlı öneri (`ruleAdviceItem`) `usage-recommendations.ts` kayıtlarından
 *    üretilir; AI yoksa/başarısızsa yedek olarak kullanılır.
 *  - Genel bilgi verir; kişisel doz, teşhis veya tedavi planı üretmez.
 */
import { recommendationFor, type AdviceSlot } from './usage-recommendations'
import { isValidTime } from './schedule'
import type { HealthProfile } from './health-profile'

export type { AdviceSlot }

export const ADVICE_SLOTS: readonly AdviceSlot[] = ['Sabah', 'Öğle', 'Akşam', 'Gece', 'Fark etmez']

export const ADVICE_LIMITS = {
  summary: 120,
  why: 280,
  food: 160,
  spacingCount: 4,
  spacing: 120,
  cautionCount: 3,
  caution: 160,
  times: 4,
} as const

/** Önbellek ömrü: 24 saat. */
export const ADVICE_TTL_MS = 24 * 60 * 60 * 1000

export interface AdviceItem {
  id: string
  slot: AdviceSlot
  times: string[]
  summary: string
  why: string
  food: string
  spacing: string[]
  cautions: string[]
  source: 'ai' | 'rules'
}

/** Danışmanın ihtiyaç duyduğu takviye alanları (ClientSupplement ile uyumlu). */
export interface AdviceSupplement {
  id: string
  name: string
  dosage?: string
  frequency?: string
  time_of_day?: string
  schedule?: string[]
}

/** Kontrol karakterlerini ve açılı ayraçları temizler, boşlukları sadeleştirir, kırpar. */
export function clipText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const cleaned = value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim()
  if (cleaned.length <= max) return cleaned
  return cleaned.slice(0, max - 1).trimEnd() + '…'
}

function cleanList(value: unknown, count: number, max: number): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const item of value) {
    const text = clipText(item, max)
    if (text && !out.includes(text)) out.push(text)
    if (out.length >= count) break
  }
  return out
}

function cleanTimes(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isValidTime))].sort().slice(0, ADVICE_LIMITS.times)
}

function toSlot(value: unknown): AdviceSlot {
  return typeof value === 'string' && (ADVICE_SLOTS as readonly string[]).includes(value)
    ? (value as AdviceSlot)
    : 'Fark etmez'
}

/** "Sabah · 08:00" gibi kısa etiket. */
export function formatAdviceWhen(advice: Pick<AdviceItem, 'slot' | 'times'>): string {
  const slot = advice.slot === 'Fark etmez' ? 'Günün uygun bir saati' : advice.slot
  return advice.times.length ? `${slot} · ${advice.times.join(', ')}` : slot
}

/** Kural tabanlı öneri; katalogda eşleşme yoksa null. */
export function ruleAdviceItem(supp: AdviceSupplement): AdviceItem | null {
  const rec = recommendationFor(supp.name ?? '')
  if (!rec) return null
  const times = cleanTimes(rec.times)
  return {
    id: supp.id,
    slot: rec.slot,
    times,
    summary: clipText(`${rec.label}: ${formatAdviceWhen({ slot: rec.slot, times })}`, ADVICE_LIMITS.summary),
    why: clipText(rec.timing, ADVICE_LIMITS.why),
    food: clipText(rec.food, ADVICE_LIMITS.food),
    spacing: cleanList(rec.spacing ?? [], ADVICE_LIMITS.spacingCount, ADVICE_LIMITS.spacing),
    cautions: cleanList([rec.caution], ADVICE_LIMITS.cautionCount, ADVICE_LIMITS.caution),
    source: 'rules',
  }
}

/**
 * Model metninden JSON nesnesini çıkarır: ``` kod bloklarını temizler,
 * ilk `{` ile son `}` arasını ayrıştırır. Başarısızsa null.
 */
export function extractJsonObject(text: unknown): unknown {
  if (typeof text !== 'string') return null
  const stripped = text.replace(/```(?:json)?/gi, '').trim()
  const start = stripped.indexOf('{')
  const end = stripped.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try { return JSON.parse(stripped.slice(start, end + 1)) } catch { return null }
}

/**
 * Güvenilmeyen model çıktısını doğrular. Kabul edilen biçimler:
 * `{ items: [...] }`, doğrudan dizi veya bunları içeren metin.
 * Bilinmeyen/tekrarlı id, eksik summary/why → öğe atılır.
 */
export function parseAdviceResponse(raw: unknown, ids: readonly string[]): AdviceItem[] {
  let value: unknown = raw
  if (typeof value === 'string') value = extractJsonObject(value)
  const list: unknown = Array.isArray(value)
    ? value
    : value && typeof value === 'object' ? (value as { items?: unknown }).items : null
  if (!Array.isArray(list)) return []

  const allowed = new Set(ids)
  const seen = new Set<string>()
  const out: AdviceItem[] = []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const r = entry as Record<string, unknown>
    const id = typeof r.id === 'string' ? r.id : typeof r.id === 'number' ? String(r.id) : ''
    if (!id || !allowed.has(id) || seen.has(id)) continue
    const summary = clipText(r.summary, ADVICE_LIMITS.summary)
    const why = clipText(r.why, ADVICE_LIMITS.why)
    if (!summary || !why) continue
    seen.add(id)
    out.push({
      id,
      slot: toSlot(r.slot),
      times: cleanTimes(r.times),
      summary,
      why,
      food: clipText(r.food, ADVICE_LIMITS.food),
      spacing: cleanList(r.spacing, ADVICE_LIMITS.spacingCount, ADVICE_LIMITS.spacing),
      cautions: cleanList(r.cautions, ADVICE_LIMITS.cautionCount, ADVICE_LIMITS.caution),
      source: 'ai',
    })
  }
  return out
}

/** AI öğesi olmayan ürünleri kural tabanlı öneriyle tamamlar; ikisi de yoksa atlar. Sıra = takviye sırası. */
export function mergeAdvice(aiItems: readonly AdviceItem[], supplements: readonly AdviceSupplement[]): AdviceItem[] {
  const byId = new Map(aiItems.map(item => [item.id, item]))
  const out: AdviceItem[] = []
  for (const s of supplements) {
    const item = byId.get(s.id) ?? ruleAdviceItem(s)
    if (item) out.push(item)
  }
  return out
}

/** id → öneri haritası (arayüzde kart başına hızlı erişim). */
export function adviceForSupplementsMap(items: readonly AdviceItem[]): Record<string, AdviceItem> {
  const map: Record<string, AdviceItem> = {}
  for (const item of items) if (!(item.id in map)) map[item.id] = item
  return map
}

/** Öneri ürünün mevcut planıyla aynı mı (tekrar uygulamaya gerek yok)? */
export function isAdviceApplied(advice: Pick<AdviceItem, 'slot' | 'times'>, supp: AdviceSupplement): boolean {
  const slotOk = advice.slot === 'Fark etmez' || supp.time_of_day === advice.slot
  const current = cleanTimes(supp.schedule ?? [])
  const target = cleanTimes(advice.times)
  return slotOk && current.length === target.length && current.every((t, i) => t === target[i])
}

/** 32-bit FNV-1a, 8 haneli hex. */
function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/**
 * Profil + liste imzası. Saat/dilim alanları BİLEREK dahil değil: "Saati uygula"
 * planı değiştirdiğinde önbellek geçersiz olup gereksiz AI isteği tetiklenmesin.
 */
export function adviceCacheKey(profile: HealthProfile | null, supplements: readonly AdviceSupplement[]): string {
  const p = profile
    ? [profile.age, profile.sex ?? '', profile.heightCm, profile.weightKg, profile.goal.join('|'),
        profile.medications, profile.conditions, profile.allergies]
    : null
  const list = [...supplements]
    .map(s => [s.id, s.name ?? '', s.dosage ?? '', s.frequency ?? ''])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  return `v1:${fnv1a(JSON.stringify({ p, list }))}`
}

/** Önbellek kaydı taze mi? (Gelecek tarihli kayıt 5 dk saat kaymasından fazlaysa bayat sayılır.) */
export function isAdviceFresh(generatedAt: unknown, now: number = Date.now()): boolean {
  const t = typeof generatedAt === 'string' ? Date.parse(generatedAt) : generatedAt
  if (typeof t !== 'number' || !Number.isFinite(t)) return false
  if (t > now + 5 * 60 * 1000) return false
  return now - t < ADVICE_TTL_MS
}

/** Profil özet çipleri: ["38 yaş", "182 cm", "82 kg", "Erkek"]. Boş alanlar atlanır. */
export function profileChips(profile: HealthProfile | null): string[] {
  if (!profile) return []
  const chips: string[] = []
  if (profile.age) chips.push(`${profile.age} yaş`)
  if (profile.heightCm) chips.push(`${profile.heightCm} cm`)
  if (profile.weightKg) chips.push(`${profile.weightKg} kg`)
  if (profile.sex === 'female') chips.push('Kadın')
  if (profile.sex === 'male') chips.push('Erkek')
  return chips
}

/** localStorage anahtarı (istemci önbelleği). */
export const ADVICE_STORAGE_KEY = 'biotrack.usage.advice.v1'

export interface AdviceCacheRecord {
  key: string
  generatedAt: string
  items: AdviceItem[]
}

/**
 * Ham önbellek metnini doğrular: anahtar eşleşmeli ve kayıt taze olmalı.
 * Öğeler yeniden sanitize edilir (depo da güvenilmeyen kaynaktır). Uymazsa null.
 */
export function readAdviceCache(raw: string | null, key: string, ids: readonly string[], now: number = Date.now()): AdviceItem[] | null {
  if (!raw) return null
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return null }
  if (!parsed || typeof parsed !== 'object') return null
  const rec = parsed as Partial<AdviceCacheRecord>
  if (rec.key !== key || !isAdviceFresh(rec.generatedAt, now)) return null
  const items = parseAdviceResponse({ items: rec.items }, ids)
  return items.length ? items : null
}
