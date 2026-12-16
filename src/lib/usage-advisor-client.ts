/**
 * Kullanım danışmanı — istemci veri katmanı.
 *
 *  - Profil yalnız `healthProfileFrom` ile gider (AI izni yoksa null → sağlık verisi gönderilmez).
 *  - AI sonucu localStorage'da 24 saat tutulur (anahtar = profil + liste imzası).
 *  - AI yoksa / hata / çevrimdışı → kural tabanlı öneriler (`fallback: true`); arayüz boş kalmaz.
 *  - Yeni tablo yok: "Saati uygula" mevcut `updateSupplement` ile time_of_day + schedule yazar.
 */
import { listSupplements, updateSupplement, supabase, type ClientSupplement } from './data'
import { loadProfileAsync } from './profile'
import { healthProfileFrom, type HealthProfile } from './health-profile'
import { readRaw, writeRaw } from './local-store'
import {
  ADVICE_STORAGE_KEY,
  adviceCacheKey,
  mergeAdvice,
  parseAdviceResponse,
  readAdviceCache,
  type AdviceCacheRecord,
  type AdviceItem,
} from './usage-advisor'

export interface UsageAdviceResult {
  items: AdviceItem[]
  /** Sonuç önbellekten geldi. */
  cached: boolean
  /** AI isteğinde sağlık profili (izinli) kullanıldı/kullanılacak. */
  profileUsed: boolean
  /** AI sonucu yok; yalnız genel kurallar gösteriliyor. */
  fallback: boolean
  /** Kullanıcıya gösterilebilir kısa hata (varsa). */
  error?: string
  profile: HealthProfile | null
  supplements: ClientSupplement[]
}

export interface UsageAdviceOptions {
  /** Önbelleği yok say, AI'dan yeniden iste ("Yenile"). */
  refresh?: boolean
  /** Ağa çıkma: önbellek tazeyse onu, değilse kuralları döndür (sayfa açılışı). */
  cacheOnly?: boolean
}

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (supabase) {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
    } catch {}
  }
  return headers
}

function writeCache(record: AdviceCacheRecord): void {
  try { writeRaw(ADVICE_STORAGE_KEY, JSON.stringify(record)) } catch { /* önbellek yazılamazsa sonuç yine gösterilir */ }
}

export async function getUsageAdvice(options: UsageAdviceOptions = {}): Promise<UsageAdviceResult> {
  const [supplements, rawProfile] = await Promise.all([listSupplements(), loadProfileAsync()])
  const profile = healthProfileFrom(rawProfile)
  const base = { profile, supplements, profileUsed: profile !== null }
  if (supplements.length === 0) return { ...base, items: [], cached: false, fallback: false }

  const ids = supplements.map(s => s.id)
  const key = adviceCacheKey(profile, supplements)
  const rules = () => mergeAdvice([], supplements)

  if (!options.refresh) {
    const cached = readAdviceCache(readRaw(ADVICE_STORAGE_KEY).raw, key, ids)
    if (cached) return { ...base, items: mergeAdvice(cached, supplements), cached: true, fallback: false }
    if (options.cacheOnly) return { ...base, items: rules(), cached: false, fallback: true }
  }

  try {
    const res = await fetch('/api/ai/advice', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        supplements: supplements.slice(0, 40).map(s => ({
          id: s.id, name: s.name.slice(0, 120), dosage: s.dosage.slice(0, 80), frequency: s.frequency.slice(0, 80),
          time_of_day: ['Sabah', 'Öğle', 'Akşam', 'Gece', 'Diğer'].includes(s.time_of_day) ? s.time_of_day : '',
          schedule: s.schedule.slice(0, 4),
        })),
        profile,
      }),
    })
    const data = (await res.json().catch(() => null)) as { ok?: boolean; items?: unknown; generatedAt?: unknown; error?: string } | null
    if (!res.ok || !data?.ok) throw new Error(data?.error || 'AI önerisi alınamadı')
    const aiItems = parseAdviceResponse({ items: data.items }, ids)
    if (aiItems.length === 0) throw new Error('AI geçerli bir öneri döndürmedi')
    const generatedAt = typeof data.generatedAt === 'string' && !Number.isNaN(Date.parse(data.generatedAt))
      ? data.generatedAt
      : new Date().toISOString()
    writeCache({ key, generatedAt, items: aiItems })
    return { ...base, items: mergeAdvice(aiItems, supplements), cached: false, fallback: false }
  } catch (e) {
    const error = e instanceof Error ? e.message : 'AI önerisi alınamadı'
    return { ...base, items: rules(), cached: false, fallback: true, error }
  }
}

/**
 * Öneriyi ürünün planına yazar. 'Fark etmez' önerisinde mevcut gün dilimi korunur.
 * false = yazılamadı (başarılı gibi davranılmaz).
 */
export async function applyAdvice(id: string, advice: Pick<AdviceItem, 'slot' | 'times'>): Promise<boolean> {
  // Kısmi güncelleme: time_of_day yazılmazsa mevcut değer korunur.
  const patch: Partial<Omit<ClientSupplement, 'id'>> = { schedule: [...advice.times] }
  if (advice.slot !== 'Fark etmez') patch.time_of_day = advice.slot
  return updateSupplement(id, patch)
}
