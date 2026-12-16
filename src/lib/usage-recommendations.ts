/**
 * TAKVİYE KULLANIM ÖNERİLERİ — bilgi amaçlı.
 *
 * Her takviye için yaygın, düşük tartışmalı kullanım önerileri: en uygun
 * zamanlama, yiyecek eşleşmesi, sinerji (birlikte iyi giden) ve dikkat notu.
 *
 * ÖNEMLİ: Tıbbi tavsiye DEĞİLDİR. Kişisel doz/endikasyon vermez. Kaynaklar
 * genel tıbbi mutabakat + NIH ODS düzeyindedir.
 *
 * Eşleşme: takviye adında (küçük harf, Türkçe karakter toleranslı) anahtar
 * kelime aramasıyla yapılır. Eşleşme yoksa öneri üretilmez.
 */

/** Önerilen gün dilimi; 'Fark etmez' = belirli bir dilim gerekmez. */
export type AdviceSlot = 'Sabah' | 'Öğle' | 'Akşam' | 'Gece' | 'Fark etmez'

export interface UsageRecommendation {
  /** Takviye adında aranacak anahtar kelimeler (küçük harf). */
  match: string[]
  /** Takviyenin tanındığı aile/grup etiketi. */
  label: string
  /** En uygun zamanlama. */
  timing: string
  /** Yiyecek eşleşmesi (birlikte/ayrı alma). */
  food: string
  /** Sinerji — birlikte iyi giden diğer takviyeler. */
  synergy: string[]
  /** Dikkat / kaçınılması gereken. */
  caution: string
  source: string
  /** Önerilen gün dilimi (kural tabanlı varsayılan). */
  slot: AdviceSlot
  /** Örnek plan saatleri, "HH:MM" (en çok 4). */
  times: string[]
  /** Kahve/çay ve diğer takviyelerle zaman ayrımı notları (isteğe bağlı). */
  spacing?: string[]
}

function norm(value: string): string {
  return value
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/İ/g, 'i')
    .replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export const RECOMMENDATIONS: UsageRecommendation[] = [
  {
    match: ['demir', 'iron', 'ferro', 'ferrous', 'ferrik', 'ferric'],
    label: 'Demir',
    timing: 'Aç karnına (veya hafif bir öğünle) almak emilimi artırır; mide rahatsızlığı olursa yemekle al.',
    food: 'C vitaminiyle birlikte al; kahve/çay ve süt ürünlerinden 1–2 saat ayrı tut.',
    synergy: ['C vitamini'],
    caution: 'Kalsiyum ve çinko ile aynı anda almaktan kaçın.',
    source: 'NIH ODS — Iron',
    slot: 'Sabah',
    times: ['07:30'],
    spacing: ['Kahve/çaydan 1–2 saat ayrı tut.', 'Kalsiyum ve çinkoyu farklı öğüne bırak.'],
  },
  {
    match: ['kalsiyum', 'calcium'],
    label: 'Kalsiyum',
    timing: 'Günlük dozu ikiye bölerek almak emilimi artırır (tek seferde ~500 mg üstü verim düşer).',
    food: 'Yemekle birlikte alınabilir.',
    synergy: ['D3', 'K2'],
    caution: 'Demir ve çinko ile aynı anda almaktan kaçın.',
    source: 'NIH ODS — Calcium',
    slot: 'Akşam',
    times: ['19:30'],
    spacing: ['Demir ve çinkodan en az 2 saat ayrı al.'],
  },
  {
    match: ['d vitamini', 'vitamin d', 'd3', 'kolekalsiferol', 'cholecalciferol'],
    label: 'D3 vitamini',
    timing: 'Sabah veya gün ortası; yağda çözündüğü için en büyük öğünle.',
    food: 'Yağlı bir öğünle al; emilim belirgin artar.',
    synergy: ['K2', 'Magnezyum'],
    caution: 'Çok yüksek dozda uzun süre kullanmaktan kaçının; düzey takibi önerilir.',
    source: 'NIH ODS — Vitamin D',
    slot: 'Sabah',
    times: ['08:00'],
  },
  {
    match: ['k2', 'menaquinon', 'menakinon', 'k vitamini', 'vitamin k', 'mk-7', 'mk7'],
    label: 'K2 vitamini',
    timing: 'Yağda çözünür; en büyük öğünle alınabilir.',
    food: 'Yağlı öğünle al.',
    synergy: ['D3'],
    caution: 'Kan sulandırıcı (warfarin) kullanıyorsan hekime danışmadan alma.',
    source: 'NIH ODS — Vitamin K',
    slot: 'Sabah',
    times: ['08:00'],
  },
  {
    match: ['magnezyum', 'magnesium'],
    label: 'Magnezyum',
    timing: 'Akşam almak gevşemeye ve uykuya yardımcı olabilir; gün içinde de alınabilir.',
    food: 'Yemekle birlikte alınabilir (mide rahatsızlığını azaltır).',
    synergy: ['D3'],
    caution: 'Çok yüksek dozda kalsiyumla aynı anda almaktan kaçın.',
    source: 'NIH ODS — Magnesium',
    slot: 'Akşam',
    times: ['21:30'],
    spacing: ['Yüksek doz kalsiyumla aynı saate koyma.'],
  },
  {
    match: ['cinko', 'zinc'],
    label: 'Çinko',
    timing: 'Aç karnına veya hafif öğünle; kahve/çaydan ayrı.',
    food: 'Bakır emilimini etkileyebilir; uzun süreli yüksek dozda bakır takviyesi değerlendirilebilir.',
    synergy: ['Bakır (uzun süreli kullanımda)'],
    caution: 'Demir ve yüksek doz kalsiyumla aynı anda almaktan kaçın.',
    source: 'NIH ODS — Zinc',
    slot: 'Sabah',
    times: ['08:00'],
    spacing: ['Kahve/çaydan 1–2 saat ayrı tut.', 'Demirle aynı saate koyma.'],
  },
  {
    match: ['c vitamini', 'vitamin c', 'askorbik asit', 'ascorbic acid'],
    label: 'C vitamini',
    timing: 'Günün herhangi bir saati; suda çözünür.',
    food: 'Demirle birlikte almak demir emilimini artırır.',
    synergy: ['Demir'],
    caution: 'Yüksek dozda mide hassasiyeti yapabilir; öğünle alınabilir.',
    source: 'NIH ODS — Vitamin C',
    slot: 'Sabah',
    times: ['08:00'],
  },
  {
    match: ['b12', 'kobalamin', 'cobalamin', 'b kompleks', 'b-kompleks', 'b vitamini', 'b6'],
    label: 'B vitaminleri',
    timing: 'Sabah veya öğlen almak genelde daha iyi; geç saatte bazılarında uykuyu etkileyebilir.',
    food: 'Yemekle birlikte alınabilir.',
    synergy: ['Folat'],
    caution: 'Uzun süreli metformin kullananlarda B12 düzeyi takip edilmeli.',
    source: 'NIH ODS — Vitamin B12',
    slot: 'Sabah',
    times: ['08:00'],
  },
  {
    match: ['folat', 'folate', 'folik asit', 'folic acid', 'b9', 'metilfolat', 'methylfolate'],
    label: 'Folat (B9)',
    timing: 'Günün herhangi bir saati.',
    food: 'Yemekle birlikte alınabilir.',
    synergy: ['B12'],
    caution: 'Yüksek dozda uzun süre kullanmadan önce B12 düzeyini kontrol ettir.',
    source: 'NIH ODS — Folate',
    slot: 'Sabah',
    times: ['08:00'],
  },
  {
    match: ['omega-3', 'omega 3', 'balık yağı', 'balik yagi', 'fish oil', 'epa', 'dha'],
    label: 'Omega-3',
    timing: 'En büyük öğünle; günün herhangi bir saati.',
    food: 'Yağlı öğünle al; emilim artar, balıksı geğirme azalır.',
    synergy: ['E vitamini (antioksidan denge)'],
    caution: 'Kan sulandırıcı kullanıyorsan hekime danış.',
    source: 'NIH ODS — Omega-3',
    slot: 'Öğle',
    times: ['12:30'],
  },
  {
    match: ['koenzim q10', 'coq10', 'ubikinon', 'ubikinol', 'ubiquinone', 'ubiquinol'],
    label: 'Koenzim Q10',
    timing: 'Sabah; yağda çözündüğü için öğünle.',
    food: 'Yağlı öğünle al.',
    synergy: ['Omega-3'],
    caution: 'Statin kullananlarda düzeyi düşebilir; hekim/eczacıya danış.',
    source: 'NIH ODS — CoQ10',
    slot: 'Sabah',
    times: ['08:00'],
  },
  {
    match: ['kreatin', 'creatine'],
    label: 'Kreatin',
    timing: 'Günün her saati olur; düzenlilik önemli.',
    food: 'Bol su ile al.',
    synergy: ['Karbonhidrat (alımda hafif destek)'],
    caution: 'Böbrek rahatsızlığında hekime danış.',
    source: 'ISSN pozisyonu',
    slot: 'Fark etmez',
    times: ['08:00'],
  },
  {
    match: ['probiyotik', 'probiotic'],
    label: 'Probiyotik',
    timing: 'Etikete göre aç veya tok; tutarlı saatte almak faydalı.',
    food: 'Etiketteki yönergeye uy.',
    synergy: ['Prebiyotik lif'],
    caution: 'Bağışıklığı baskılanmış kişilerde hekime danış.',
    source: 'Genel mutabakat',
    slot: 'Sabah',
    times: ['07:45'],
  },
  {
    match: ['melatonin'],
    label: 'Melatonin',
    timing: 'Yalnızca akşam, uykudan 30–60 dk önce; gündüz alınmaz.',
    food: 'Yiyecekle alınması gerekmez.',
    synergy: ['Magnezyum'],
    caution: 'Düzenli ilaç kullananlar hekime danışmalı.',
    source: 'NIH ODS — Melatonin',
    slot: 'Gece',
    times: ['22:00'],
  },
]

/** Bir ada göre kullanım önerisini döndürür; eşleşme yoksa null. */
export function recommendationFor(name: string): UsageRecommendation | null {
  const n = norm(name)
  if (!n) return null
  for (const rec of RECOMMENDATIONS) {
    if (rec.match.some(k => n.includes(k))) return rec
  }
  return null
}

/** Birden çok ad için önerileri (tanınanları) döndürür, tekrar etmeden. */
export function recommendationsFor(names: string[]): { name: string; rec: UsageRecommendation }[] {
  const out: { name: string; rec: UsageRecommendation }[] = []
  const seenLabel = new Set<string>()
  for (const name of names) {
    const rec = recommendationFor(name)
    if (!rec || seenLabel.has(rec.label)) continue
    seenLabel.add(rec.label)
    out.push({ name: name.trim(), rec })
  }
  return out
}
