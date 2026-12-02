/**
 * src/lib/labs/rules.ts sözleşme testleri (spec Bölüm 5).
 * Çalıştırma: node scripts/test-labs-rules.cjs
 */
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')

const { LAB_RULES, LAB_SOURCES, URGENT_MESSAGE, evaluateLabRules } =
  require(libPath('labs/rules.ts'))

let checks = 0
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++ }
const ok = (v, msg) => { assert.ok(v, msg); checks++ }

const R = (analyteCode, interpretation) => ({ analyteCode, interpretation })
const S = (...names) => names.map(name => ({ name }))
const has = (notes, ruleId) => notes.some(n => n.ruleId === ruleId)

// ── Yapı ─────────────────────────────────────────────────────────────────
eq(LAB_RULES.length, 10, '10 kural olmalı')
eq(new Set(LAB_RULES.map(r => r.id)).size, 10, 'kural id tekil olmalı')
ok(typeof URGENT_MESSAGE === 'string' && /hekim/i.test(URGENT_MESSAGE), 'acil metni hekim içermeli')
for (const src of Object.values(LAB_SOURCES)) {
  ok(/^https:\/\//.test(src.url), `kaynak https olmalı: ${src.id}`)
}

// ── Kural tetikleri (spec Bölüm 5) ──────────────────────────────────────
// D3 ↔ 25-OH D (L)
eq(evaluateLabRules([R('vitd', 'L')], S('Kolekalsiferol 1000 IU')).length, 1, 'D3 + vitd L → 1 not')
eq(evaluateLabRules([R('vitd', 'L')], S('Omega-3')).length, 0, 'D3 yok → 0 not')
eq(evaluateLabRules([R('vitd', 'N')], S('Kolekalsiferol')).length, 0, 'vitd N → 0 not')

// Demir ↔ Ferritin (L), Demir ↔ Hb (L)
ok(has(evaluateLabRules([R('ferritin', 'L')], S('Demir bisglisinat')), 'demir-ferritin'), 'demir + ferritin L')
ok(has(evaluateLabRules([R('hgb', 'L')], S('Ferrous sulfat')), 'demir-hgb'), 'demir + hgb L')

// B12 ↔ B12 (L), B12 ↔ MMA (H)
ok(has(evaluateLabRules([R('b12', 'L')], S('Metilkobalamin')), 'b12-b12'), 'b12 + b12 L')
ok(has(evaluateLabRules([R('mma', 'H')], S('B12 vitamini')), 'b12-mma'), 'b12 + mma H')
eq(has(evaluateLabRules([R('mma', 'N')], S('B12')), 'b12-mma'), false, 'mma N → tetiklemez')

// Mg ↔ serum Mg (her ölçüm, N dahil)
ok(has(evaluateLabRules([R('mg', 'N')], S('Magnezyum sitrat')), 'mg-mg'), 'Mg her ölçüm (N)')

// Omega-3 ↔ TG (H)
ok(has(evaluateLabRules([R('tg', 'H')], S('Balık yağı')), 'omega3-tg'), 'omega-3 + tg H')

// Çinko ↔ Bakır (L)
ok(has(evaluateLabRules([R('copper', 'L')], S('Çinko pikolinat')), 'cinko-copper'), 'çinko + bakır L')

// Biotin ↔ TSH (her ölçüm) — EN ve TR yazım
ok(has(evaluateLabRules([R('tsh', 'N')], S('Biotin 5000 mcg')), 'biotin-tsh'), 'biotin + tsh (N)')
ok(has(evaluateLabRules([R('tsh', 'N')], S('Biyotin')), 'biotin-tsh'), 'biyotin (TR) + tsh')

// Kalsiyum ↔ serum Ca (L veya H)
ok(has(evaluateLabRules([R('ca', 'L')], S('Kalsiyum sitrat')), 'kalsiyum-ca'), 'kalsiyum + ca L')
ok(has(evaluateLabRules([R('ca', 'H')], S('Calcium carbonate')), 'kalsiyum-ca'), 'kalsiyum + ca H')

// ── Acil uyarı: LL/HH takviyesiz bile ───────────────────────────────────
const urgent = evaluateLabRules([R('ca', 'LL')], [])
ok(urgent.some(n => n.kind === 'urgent'), 'LL takviyesiz bile urgent')
ok(urgent.some(n => n.kind === 'urgent' && /hekim/i.test(n.text)), 'urgent metni hekim içerir')
ok(evaluateLabRules([R('hgb', 'HH')], []).some(n => n.kind === 'urgent'), 'HH takviyesiz urgent')
eq(evaluateLabRules([R('ca', 'N')], []).length, 0, 'N değer urgent üretmez')

// ── Not içerik kuralları (her not: ≥1 https kaynak + nötr dil) ─────────
const allNotes = [
  ...evaluateLabRules([R('vitd', 'L')], S('D3')),
  ...evaluateLabRules([R('ca', 'LL'), R('tsh', 'N')], S('Biotin')),
]
ok(allNotes.length >= 2, 'örnek notlar üretildi')
for (const n of allNotes) {
  ok(Array.isArray(n.sources) && n.sources.length >= 1 && n.sources.every(s => /^https:\/\//.test(s.url)),
    `her not ≥1 https kaynak: ${n.ruleId}`)
  ok(/hekim/i.test(n.text), `metin hekim içerir: ${n.ruleId}`)
  ok(!/(eksikliğiniz var|başlatın|mg alın)/i.test(n.text), `yasak ifade yok: ${n.ruleId}`)
  ok(typeof n.analyteCode === 'string' && (n.kind === 'rule' || n.kind === 'urgent'), 'LabNote şeması')
}

// Determinizm
eq(evaluateLabRules([R('vitd', 'L')], S('D3')), evaluateLabRules([R('vitd', 'L')], S('D3')), 'deterministik')

console.log(`labs-rules: ${checks} kontrol geçti`)
