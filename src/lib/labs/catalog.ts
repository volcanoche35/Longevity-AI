/**
 * Kan tahlili belirteç kataloğu (Faz 0).
 *
 * İlkeler (docs/superpowers/specs/2026-12-02-kan-tahlili-design.md):
 *  - D1: Katalogda referans aralığı YOK. İşaretleme yalnız laboratuvarın kendi aralığıyla yapılır.
 *  - D2: Her belirteçte LOINC kodu (loinc.org'da 2026-12-02'de tek tek doğrulandı). LOINC ücretsiz,
 *    ticari kullanım serbest; kod/ad değiştirilmez (https://loinc.org/kb/license).
 *    Not: ldl = 13457-7 "hesaplanmış LDL" temsilî koddur; doğrudan ölçülen LDL'nin kodu farklıdır.
 *  - D3: Birim çevirme yok. `units` yalnız ayrıştırıcının birimi tanıması içindir.
 *  - Eş anlamlılar TAM token dizisiyle eşleşir (alt-dize araması yok); en uzun eşleşme kazanır
 *    ("HDL Kolesterol" → hdl, "Hemoglobin A1c" → hba1c).
 */

export type AnalyteCode =
  | 'vitd' | 'b12' | 'mma' | 'folate'
  | 'ferritin' | 'hgb' | 'iron' | 'tibc' | 'uibc'
  | 'tsh' | 'hba1c' | 'glucose'
  | 'mg' | 'zinc' | 'copper' | 'ca'
  | 'tg' | 'chol' | 'ldl' | 'hdl'
  | 'crea' | 'alt' | 'ast' | 'alb' | 'crp'

/** Takviye ailesi — interaction-review.ts aileleri + yalnız bu modülün kullandığı 'biotin'. */
export type LabFamily =
  | 'd3' | 'b12' | 'folat' | 'demir' | 'magnezyum' | 'cinko' | 'bakir' | 'kalsiyum' | 'omega-3' | 'biotin'

export interface Analyte {
  code: AnalyteCode
  loinc: string
  nameTr: string
  synonyms: string[]
  units: string[]
  families: LabFamily[]
}

export const ANALYTES: Analyte[] = [
  { code: 'vitd', loinc: '62292-8', nameTr: '25-OH D vitamini',
    synonyms: ['d vitamini', 'vitamin d', '25 oh d', '25 oh vitamin d', '25 oh d vitamini', '25 hidroksi vitamin d', '25 hidroksi d vitamini', '25 hydroxyvitamin d'],
    units: ['ng/mL', 'nmol/L'], families: ['d3'] },
  { code: 'b12', loinc: '2132-9', nameTr: 'B12 vitamini',
    synonyms: ['b12', 'vitamin b12', 'b12 vitamini', 'kobalamin', 'cobalamin'],
    units: ['pg/mL', 'pmol/L'], families: ['b12'] },
  { code: 'mma', loinc: '13964-2', nameTr: 'Metilmalonik asit',
    synonyms: ['metilmalonik asit', 'methylmalonic acid', 'mma'],
    units: ['µmol/L', 'nmol/L'], families: ['b12'] },
  { code: 'folate', loinc: '2284-8', nameTr: 'Folat',
    synonyms: ['folat', 'folate', 'folik asit', 'folic acid', 'vitamin b9', 'b9'],
    units: ['ng/mL', 'nmol/L'], families: ['folat'] },
  { code: 'ferritin', loinc: '2276-4', nameTr: 'Ferritin',
    synonyms: ['ferritin'],
    units: ['ng/mL', 'µg/L'], families: ['demir'] },
  { code: 'hgb', loinc: '718-7', nameTr: 'Hemoglobin',
    synonyms: ['hemoglobin', 'hgb', 'hb'],
    units: ['g/dL', 'g/L'], families: ['demir'] },
  { code: 'iron', loinc: '2498-4', nameTr: 'Serum demiri',
    synonyms: ['demir', 'serum demiri', 'serum demir', 'iron', 'serum iron'],
    units: ['µg/dL', 'µmol/L'], families: ['demir'] },
  { code: 'tibc', loinc: '2500-7', nameTr: 'Total demir bağlama kapasitesi',
    synonyms: ['demir baglama kapasitesi', 'total demir baglama kapasitesi', 'tdbk', 'tibc', 'total iron binding capacity'],
    units: ['µg/dL', 'µmol/L'], families: ['demir'] },
  { code: 'uibc', loinc: '2501-5', nameTr: 'Doymamış demir bağlama kapasitesi',
    synonyms: ['uibc', 'doymamis demir baglama kapasitesi', 'unsaturated iron binding capacity'],
    units: ['µg/dL', 'µmol/L'], families: ['demir'] },
  { code: 'tsh', loinc: '3016-3', nameTr: 'TSH',
    synonyms: ['tsh', 'tirotropin', 'thyrotropin', 'tiroid stimulan hormon', 'thyroid stimulating hormone'],
    units: ['µIU/mL', 'mIU/L'], families: [] },
  { code: 'hba1c', loinc: '4548-4', nameTr: 'HbA1c',
    synonyms: ['hba1c', 'hemoglobin a1c', 'a1c', 'glikozile hemoglobin', 'glike hemoglobin'],
    units: ['%', 'mmol/mol'], families: [] },
  { code: 'glucose', loinc: '2345-7', nameTr: 'Glukoz',
    synonyms: ['glukoz', 'glucose', 'aclik glukoz', 'aclik kan sekeri', 'kan sekeri'],
    units: ['mg/dL', 'mmol/L'], families: [] },
  { code: 'mg', loinc: '19123-9', nameTr: 'Magnezyum',
    synonyms: ['magnezyum', 'magnesium'],
    units: ['mg/dL', 'mmol/L'], families: ['magnezyum'] },
  { code: 'zinc', loinc: '5763-8', nameTr: 'Çinko',
    synonyms: ['cinko', 'zinc'],
    units: ['µg/dL', 'µmol/L'], families: ['cinko'] },
  { code: 'copper', loinc: '5631-7', nameTr: 'Bakır',
    synonyms: ['bakir', 'copper'],
    units: ['µg/dL', 'µmol/L'], families: ['bakir', 'cinko'] },
  { code: 'ca', loinc: '17861-6', nameTr: 'Kalsiyum',
    synonyms: ['kalsiyum', 'calcium'],
    units: ['mg/dL', 'mmol/L'], families: ['kalsiyum'] },
  { code: 'tg', loinc: '2571-8', nameTr: 'Trigliserit',
    synonyms: ['trigliserit', 'trigliserid', 'triglyceride', 'triglycerides'],
    units: ['mg/dL', 'mmol/L'], families: ['omega-3'] },
  { code: 'chol', loinc: '2093-3', nameTr: 'Total kolesterol',
    synonyms: ['kolesterol', 'total kolesterol', 'cholesterol', 'total cholesterol'],
    units: ['mg/dL', 'mmol/L'], families: [] },
  { code: 'ldl', loinc: '13457-7', nameTr: 'LDL kolesterol',
    synonyms: ['ldl', 'ldl kolesterol', 'ldl k', 'ldl cholesterol'],
    units: ['mg/dL', 'mmol/L'], families: [] },
  { code: 'hdl', loinc: '2085-9', nameTr: 'HDL kolesterol',
    synonyms: ['hdl', 'hdl kolesterol', 'hdl k', 'hdl cholesterol'],
    units: ['mg/dL', 'mmol/L'], families: [] },
  { code: 'crea', loinc: '2160-0', nameTr: 'Kreatinin',
    synonyms: ['kreatinin', 'creatinine', 'krea'],
    units: ['mg/dL', 'µmol/L'], families: [] },
  { code: 'alt', loinc: '1742-6', nameTr: 'ALT',
    synonyms: ['alt', 'sgpt', 'alanin aminotransferaz', 'alanine aminotransferase'],
    units: ['U/L'], families: [] },
  { code: 'ast', loinc: '1920-8', nameTr: 'AST',
    synonyms: ['ast', 'sgot', 'aspartat aminotransferaz', 'aspartate aminotransferase'],
    units: ['U/L'], families: [] },
  { code: 'alb', loinc: '1751-7', nameTr: 'Albümin',
    synonyms: ['albumin'],
    units: ['g/dL', 'g/L'], families: [] },
  { code: 'crp', loinc: '1988-5', nameTr: 'CRP',
    synonyms: ['crp', 'c reaktif protein', 'c reactive protein', 'hs crp'],
    units: ['mg/L', 'mg/dL'], families: [] },
]

const BY_CODE = new Map(ANALYTES.map(a => [a.code, a]))

export function getAnalyte(code: string): Analyte | undefined {
  return BY_CODE.get(code as AnalyteCode)
}

/* ── Normalizasyon ───────────────────────────────────────────────────── */

const TR_FOLD: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', µ: 'u', μ: 'u' }

/** Tek karakteri katla: harf/rakam → küçük ASCII, diğer her şey → ' '. Uzunluğu korur (indeks eşlemesi için). */
function foldChar(ch: string): string {
  const lower = ch.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const c = lower.charAt(0)
  const folded = TR_FOLD[c] ?? c
  return /[a-z0-9]/.test(folded) ? folded : ' '
}

/** Türkçe toleranslı, noktalamasız, tek boşluklu metin. */
export function normalizeText(value: string): string {
  return Array.from(value, foldChar).join('').replace(/\s+/g, ' ').trim()
}

interface Token { text: string; start: number; end: number }

function tokenize(line: string): Token[] {
  const tokens: Token[] = []
  let cur = ''
  let start = -1
  for (let i = 0; i < line.length; i++) {
    const f = foldChar(line[i])
    if (f === ' ') {
      if (cur) { tokens.push({ text: cur, start, end: i }); cur = '' }
    } else {
      if (!cur) start = i
      cur += f
    }
  }
  if (cur) tokens.push({ text: cur, start, end: line.length })
  return tokens
}

const PHRASES: { analyte: Analyte; tokens: string[] }[] = ANALYTES.flatMap(analyte =>
  analyte.synonyms.map(s => ({ analyte, tokens: normalizeText(s).split(' ') })),
)

export interface AnalyteMatch {
  analyte: Analyte
  /** Eşleşen ifadenin satırdaki bitiş indeksi (değer araması buradan başlar). */
  end: number
}

/** Satırdaki en uzun eş anlamlı eşleşmesi; eşitlikte en erken başlayan. Yoksa null. */
export function findAnalyte(line: string): AnalyteMatch | null {
  const tokens = tokenize(line)
  let best: { analyte: Analyte; len: number; startIdx: number; end: number } | null = null
  for (let i = 0; i < tokens.length; i++) {
    for (const p of PHRASES) {
      if (i + p.tokens.length > tokens.length) continue
      let hit = true
      for (let j = 0; j < p.tokens.length; j++) {
        if (tokens[i + j].text !== p.tokens[j]) { hit = false; break }
      }
      if (!hit) continue
      const len = p.tokens.length
      if (!best || len > best.len || (len === best.len && i < best.startIdx)) {
        best = { analyte: p.analyte, len, startIdx: i, end: tokens[i + len - 1].end }
      }
    }
  }
  return best ? { analyte: best.analyte, end: best.end } : null
}

/**
 * Karşılaştırma anahtarı: küçük harf, boşluksuz, µ/μ/mc → u.
 * Yalnız sayısal olarak BİREBİR eş birimler birleştirilir (mIU/L ≡ µIU/mL, µU/mL ≡ µIU/mL).
 * Bu bir dönüştürme değildir (D3).
 */
export function normalizeUnit(unit: string): string {
  const u = unit.trim().toLowerCase().replace(/\s+/g, '').replace(/[µμ]/g, 'u').replace(/^mc/, 'u')
  if (u === 'miu/l' || u === 'uu/ml' || u === 'uiu/ml' || u === 'mu/l') return 'uiu/ml'
  return u
}
