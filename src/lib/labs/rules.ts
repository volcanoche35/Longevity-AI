/**
 * Kan tahlili ↔ takviye kuralları (Faz 0, spec Bölüm 5).
 *
 * 10 deterministik kural: kullanıcının takviye envanteri (recognizeFamilies) ile
 * tahlil sonuçlarının işaretini (interpret) eşler. Ağ/AI çağrısı yok; çıktı saftır.
 * Ayrıca LL/HH (laboratuvarın kritik işareti) olan her değer için takviyeden bağımsız
 * acil uyarı üretir. Metinler nötrdür: tanı/tedavi/doz yok, her biri "hekim" içerir.
 *
 * Kaynaklar (spec Bölüm 5): NIH ODS (D, B12, demir, Mg, omega-3, çinko, Ca, bakır),
 * FDA biotin uyarısı, MedlinePlus (ferritin, Hb).
 */

import type { AnalyteCode } from './catalog'
import type { Interpretation } from './interpret'
import { recognizeFamilies } from '../interaction-review'

export interface LabSource {
  id: string
  label: string
  url: string
}

type LabSourceId =
  | 'ods-vitamin-d' | 'ods-iron' | 'ods-b12' | 'ods-magnesium'
  | 'ods-zinc' | 'ods-copper' | 'ods-omega3' | 'ods-calcium'
  | 'fda-biotin' | 'medlineplus-ferritin' | 'medlineplus-hemoglobin' | 'medlineplus-labs'

export const LAB_SOURCES: Record<LabSourceId, LabSource> = {
  'ods-vitamin-d': { id: 'ods-vitamin-d', label: 'NIH ODS — Vitamin D Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/' },
  'ods-iron': { id: 'ods-iron', label: 'NIH ODS — Iron Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Iron-HealthProfessional/' },
  'ods-b12': { id: 'ods-b12', label: 'NIH ODS — Vitamin B12 Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/VitaminB12-HealthProfessional/' },
  'ods-magnesium': { id: 'ods-magnesium', label: 'NIH ODS — Magnesium Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Magnesium-HealthProfessional/' },
  'ods-zinc': { id: 'ods-zinc', label: 'NIH ODS — Zinc Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Zinc-HealthProfessional/' },
  'ods-copper': { id: 'ods-copper', label: 'NIH ODS — Copper Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Copper-HealthProfessional/' },
  'ods-omega3': { id: 'ods-omega3', label: 'NIH ODS — Omega-3 Fatty Acids Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Omega3FattyAcids-HealthProfessional/' },
  'ods-calcium': { id: 'ods-calcium', label: 'NIH ODS — Calcium Fact Sheet', url: 'https://ods.od.nih.gov/factsheets/Calcium-HealthProfessional/' },
  'fda-biotin': { id: 'fda-biotin', label: 'FDA — Biotin may interfere with lab tests', url: 'https://www.fda.gov/medical-devices/safety-communications/update-fda-warns-biotin-may-interfere-lab-tests-fda-safety-communication' },
  'medlineplus-ferritin': { id: 'medlineplus-ferritin', label: 'MedlinePlus — Ferritin Blood Test', url: 'https://medlineplus.gov/lab-tests/ferritin-blood-test/' },
  'medlineplus-hemoglobin': { id: 'medlineplus-hemoglobin', label: 'MedlinePlus — Hemoglobin Test', url: 'https://medlineplus.gov/lab-tests/hemoglobin-test/' },
  'medlineplus-labs': { id: 'medlineplus-labs', label: 'MedlinePlus — Laboratory Tests', url: 'https://medlineplus.gov/lab-tests/' },
}

export const URGENT_MESSAGE =
  'Bu değer için vakit kaybetmeden hekiminize başvurun.'

export interface LabNote {
  ruleId: string
  analyteCode: AnalyteCode
  kind: 'rule' | 'urgent'
  text: string
  sources: LabSource[]
}

type Need = 'd3' | 'demir' | 'b12' | 'magnezyum' | 'omega-3' | 'cinko' | 'kalsiyum' | 'biotin'

interface LabRule {
  id: string
  need: Need
  analyteCode: AnalyteCode
  trigger: (i: Interpretation) => boolean
  text: string
  sourceIds: LabSourceId[]
}

const isL = (i: Interpretation) => i === 'L'
const isH = (i: Interpretation) => i === 'H'
const isLowHigh = (i: Interpretation) => i === 'L' || i === 'H' || i === 'LL' || i === 'HH'
const anyMeasure = () => true

export const LAB_RULES: LabRule[] = [
  {
    id: 'd3-vitd', need: 'd3', analyteCode: 'vitd', trigger: isL, sourceIds: ['ods-vitamin-d'],
    text: 'D vitamini (D3) takviyesi kullanıyorsunuz; 25-OH D vitamini değeriniz laboratuvar aralığının altında görünüyor. D vitamini düzeyinizin değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'demir-ferritin', need: 'demir', analyteCode: 'ferritin', trigger: isL, sourceIds: ['ods-iron', 'medlineplus-ferritin'],
    text: 'Demir takviyesi kullanırken ferritin değeriniz laboratuvar aralığının altında görünüyor. Demir durumunuzun değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'demir-hgb', need: 'demir', analyteCode: 'hgb', trigger: isL, sourceIds: ['ods-iron', 'medlineplus-hemoglobin'],
    text: 'Demir takviyesi kullanırken hemoglobin değeriniz laboratuvar aralığının altında görünüyor. Bu durumun değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'b12-b12', need: 'b12', analyteCode: 'b12', trigger: isL, sourceIds: ['ods-b12'],
    text: 'B12 takviyesi kullanırken B12 vitamin değeriniz laboratuvar aralığının altında görünüyor. B12 düzeyinizin değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'b12-mma', need: 'b12', analyteCode: 'mma', trigger: isH, sourceIds: ['ods-b12'],
    text: 'B12 takviyesi kullanırken metilmalonik asit değeriniz laboratuvar aralığının üstünde görünüyor; bu, B12 durumunuz açısından değerlendirilmelidir. Hekiminize danışın.',
  },
  {
    id: 'mg-mg', need: 'magnezyum', analyteCode: 'mg', trigger: anyMeasure, sourceIds: ['ods-magnesium'],
    text: 'Magnezyum takviyesi kullanıyorsunuz ve bir serum magnezyum sonucunuz var. Magnezyum durumunuzun değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'omega3-tg', need: 'omega-3', analyteCode: 'tg', trigger: isH, sourceIds: ['ods-omega3'],
    text: 'Omega-3 takviyesi kullanırken trigliserit değeriniz laboratuvar aralığının üstünde görünüyor. Bu değerin değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'cinko-copper', need: 'cinko', analyteCode: 'copper', trigger: isL, sourceIds: ['ods-copper', 'ods-zinc'],
    text: 'Çinko takviyesi kullanırken bakır değeriniz laboratuvar aralığının altında görünüyor. Bakır durumunuzun değerlendirilmesi için hekiminize danışın.',
  },
  {
    id: 'biotin-tsh', need: 'biotin', analyteCode: 'tsh', trigger: anyMeasure, sourceIds: ['fda-biotin'],
    text: 'Biotin (B7) takviyesi kullanıyorsunuz; biotin bazı laboratuvar testlerinde (TSH dahil) ölçüm girişimine yol açabilir. TSH sonucunuzun güvenilirliği için hekiminize danışın.',
  },
  {
    id: 'kalsiyum-ca', need: 'kalsiyum', analyteCode: 'ca', trigger: isLowHigh, sourceIds: ['ods-calcium'],
    text: 'Kalsiyum takviyesi kullanırken serum kalsiyum değeriniz laboratuvar aralığının dışında görünüyor. Kalsiyum durumunuzun değerlendirilmesi için hekiminize danışın.',
  },
]

/* ── Biotin tespiti (recognizeFamilies 'biotin' ailesini içermez) ─────────── */

function containsBiotin(name: string): boolean {
  const n = name.toLocaleLowerCase('tr').replace(/ı/g, 'i')
  return /biotin|biyotin|\bb7\b/.test(n)
}

function presentNeeds(supplements: { name: string }[]): Set<string> {
  const present = new Set<string>()
  for (const s of supplements) {
    if (!s || typeof s.name !== 'string') continue
    for (const f of recognizeFamilies(s.name)) present.add(f)
    if (containsBiotin(s.name)) present.add('biotin')
  }
  return present
}

function sourcesFor(ids: LabSourceId[]): LabSource[] {
  return ids.map(id => LAB_SOURCES[id])
}

export interface LabResultInput {
  analyteCode: AnalyteCode
  interpretation: Interpretation
}

/**
 * Takviye envanteri + tahlil sonuçlarını değerlendirir. Saf fonksiyon:
 * aynı girdi → aynı çıktı, yan etki yok, ağ/AI çağrısı yok.
 * - Her eşleşen kural için bir not (kural + analyte başına bir kez).
 * - LL/HH olan her sonuç için takviyeden bağımsız bir acil uyarı.
 */
export function evaluateLabRules(
  results: LabResultInput[],
  supplements: { name: string }[],
): LabNote[] {
  const safeResults = Array.isArray(results) ? results : []
  const safeSupps = Array.isArray(supplements) ? supplements : []
  const present = presentNeeds(safeSupps)
  const notes: LabNote[] = []
  const seen = new Set<string>()

  for (const rule of LAB_RULES) {
    if (!present.has(rule.need)) continue
    for (const res of safeResults) {
      if (!res || res.analyteCode !== rule.analyteCode) continue
      if (!rule.trigger(res.interpretation)) continue
      const key = `${rule.id}|${res.analyteCode}`
      if (seen.has(key)) continue
      seen.add(key)
      notes.push({
        ruleId: rule.id,
        analyteCode: res.analyteCode,
        kind: 'rule',
        text: rule.text,
        sources: sourcesFor(rule.sourceIds),
      })
    }
  }

  for (const res of safeResults) {
    if (res && (res.interpretation === 'LL' || res.interpretation === 'HH')) {
      notes.push({
        ruleId: `urgent-${res.analyteCode}`,
        analyteCode: res.analyteCode,
        kind: 'urgent',
        text: URGENT_MESSAGE,
        sources: [LAB_SOURCES['medlineplus-labs']],
      })
    }
  }

  return notes
}
