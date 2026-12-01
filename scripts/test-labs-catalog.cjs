/**
 * src/lib/labs/catalog.ts sözleşme testleri.
 * Çalıştırma: node scripts/test-labs-catalog.cjs
 */
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')

const { ANALYTES, getAnalyte, findAnalyte, normalizeUnit, normalizeText } = require(libPath('labs/catalog.ts'))

let checks = 0
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++ }
const ok = (c, msg) => { assert.ok(c, msg); checks++ }

// ── 1. Katalog bütünlüğü ────────────────────────────────────────────────
eq(ANALYTES.length, 25, '25 belirteç')
eq(new Set(ANALYTES.map(a => a.code)).size, 25, 'kodlar tekil')
eq(new Set(ANALYTES.map(a => a.loinc)).size, 25, 'LOINC tekil')
for (const a of ANALYTES) {
  ok(/^\d{1,6}-\d$/.test(a.loinc), `LOINC biçimi: ${a.code}`)
  ok(a.nameTr.length > 1, `ad: ${a.code}`)
  ok(a.synonyms.length >= 1, `eş anlamlı: ${a.code}`)
  ok(a.units.length >= 1, `birim: ${a.code}`)
  ok(!('refLow' in a) && !('range' in a), `yedek aralık YOK (D1): ${a.code}`)
}
eq(getAnalyte('vitd').loinc, '62292-8')
eq(getAnalyte('ferritin').loinc, '2276-4')
eq(getAnalyte('yok-boyle'), undefined)

// ── 2. Satırdan belirteç bulma ─────────────────────────────────────────
const code = line => findAnalyte(line)?.analyte.code ?? null
eq(code('HDL Kolesterol 52 mg/dL 40 - 60'), 'hdl')
eq(code('LDL-K 130 mg/dL'), 'ldl')
eq(code('Total Kolesterol 210 mg/dL'), 'chol')
eq(code('Kolesterol 210 mg/dL'), 'chol')
eq(code('D Vitamini (25-OH) 18,4 ng/mL 30-100'), 'vitd')
eq(code('25-OH Vitamin D 18,4'), 'vitd')
eq(code('Hemoglobin A1c 5,4 %'), 'hba1c')
eq(code('HbA1c 5,4 %'), 'hba1c')
eq(code('Hemoglobin 14,2 g/dL'), 'hgb')
eq(code('HGB 14.2 g/dL'), 'hgb')
eq(code('Serum Demiri 85 µg/dL'), 'iron')
eq(code('Demir (Fe) 85'), 'iron')
eq(code('Demir Bağlama Kapasitesi (TDBK) 320'), 'tibc')
eq(code('UIBC 250 µg/dL'), 'uibc')
eq(code('Ferritin 22 ng/mL'), 'ferritin')
eq(code('Vitamin B12 310 pg/mL'), 'b12')
eq(code('TSH 2,1 µIU/mL'), 'tsh')
eq(code('Glukoz (Açlık) 92 mg/dL'), 'glucose')
eq(code('Kreatinin 0,9 mg/dL'), 'crea')
eq(code('ALT (SGPT) 24 U/L'), 'alt')
eq(code('AST (SGOT) 21 U/L'), 'ast')
eq(code('CRP 0,3 mg/L'), 'crp')
eq(code('Folat 8 ng/mL'), 'folate')
eq(code('Magnezyum 2,1 mg/dL'), 'mg')
eq(code('Çinko 90 µg/dL'), 'zinc')
eq(code('Bakır 100'), 'copper')
eq(code('Kalsiyum 9,6 mg/dL'), 'ca')
eq(code('Trigliserit 140 mg/dL'), 'tg')
eq(code('Albümin 4,5 g/dL'), 'alb')
eq(code('Metilmalonik asit 0,2'), 'mma')
eq(code('Hasta Adı: Ayşe Demir'), 'iron') // satır filtreleme redact'in işi; katalog yalnız eşleştirir
eq(code('Lökosit 6,2'), null)
eq(code(''), null)

// Eşleşmenin bittiği yer değerden önce
const m = findAnalyte('Ferritin 22 ng/mL')
ok(m && 'Ferritin 22 ng/mL'.slice(m.end).trim().startsWith('22'), 'end değerden önce')

// ── 3. Birim normalizasyonu ────────────────────────────────────────────
eq(normalizeUnit('µg/dL'), normalizeUnit('ug/dl'))
eq(normalizeUnit('μg/dL'), normalizeUnit('mcg/dL'))
eq(normalizeUnit('mIU/L'), normalizeUnit('µIU/mL'))
eq(normalizeUnit(' ng/mL '), 'ng/ml')
ok(normalizeUnit('mg/dL') !== normalizeUnit('mmol/L'))
eq(normalizeText('Çinko İŞARET'), 'cinko isaret')

console.log(`labs-catalog: ${checks} kontrol geçti`)
