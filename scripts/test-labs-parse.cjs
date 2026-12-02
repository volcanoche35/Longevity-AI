/**
 * src/lib/labs/{redact,parse-report,pdf-text}.ts sözleşme testleri (spec Bölüm 5, Task 4).
 * Çalıştırma: node scripts/test-labs-parse.cjs
 */
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')

const { redactIdentifiers } = require(libPath('labs/redact.ts'))
const { parseReportText } = require(libPath('labs/parse-report.ts'))
const { extractPdfText } = require(libPath('labs/pdf-text.ts'))

let checks = 0
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++ }
const ok = (v, m) => { assert.ok(v, m); checks++ }

// ── Elle üretilmiş geçerli PDF (tek sayfa, klasik xref) ─────────────────
function escapePdf(s) { return s.replace(/([\\()])/g, '\\$1') }
function buildPdf(lines) {
  const text = lines.map((l, i) => `${i === 0 ? '' : 'T* '}(${escapePdf(l)}) Tj`).join('\n')
  const content = `BT\n/F1 11 Tf\n14 TL\n40 760 Td\n${text}\nET`
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offs = []
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  offs.forEach(o => { pdf += `${String(o).padStart(10, '0')} 00000 n \n` })
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

const SAMPLE = [
  'Ad Soyad: Ali Veli',
  'T.C. Kimlik No: 12345678901',
  'Protokol No: 987654',
  'Doğum Tarihi: 01.01.1980',
  'Numune Tarihi: 01.12.2026',
  '',
  'Hemoglobin 13,2 g/dL 13,5-17,5',
  'Hemoglobin 12,0 g/dL 13,5-17,5', // duplicate → ilki kazanır
  'Ferritin 22 ng/mL 15-150',
  'B12 250 pg/mL 200-900',
  'TSH 2,1 µIU/mL 0,4-4,0',
  'Kalsiyum 9,8 mg/dL 8,6-10,2',
  '25-OH D Vitamini 18,4 ng/mL 30-100 L',
  'Trigliserit 180 mg/dL 0-150 H',
  'Glukoz 95 mg/dL 70-100',
].join('\n')

async function run() {
  // ── redact ─────────────────────────────────────────────────────────────
  const red = redactIdentifiers(SAMPLE)
  ok(red.removedLines >= 4, 'kimlik satırları silindi (>=4)')
  ok(!/ali veli/i.test(red.text), 'ad kalmadı')
  ok(!/12345678901/.test(red.text), 'TC kalmadı')
  ok(!/987654/.test(red.text), 'protokol kalmadı')
  ok(!/01\.01\.1980/.test(red.text), 'doğum tarihi kalmadı')
  ok(/Numune Tarihi/.test(red.text), 'numune tarihi korunur')

  // ── parseReportText ────────────────────────────────────────────────────
  const parsed = parseReportText(SAMPLE)
  eq(parsed.takenOn, '2026-12-01', 'tarih = numune tarihi ISO')
  eq(parsed.rows.length, 8, '8 satır (duplicate sayılmaz)')
  const json = JSON.stringify(parsed)
  ok(!/ali veli/i.test(json), 'JSON ad içermez')
  ok(!/12345678901/.test(json), 'JSON TC içermez')
  ok(!/987654/.test(json), 'JSON protokol içermez')
  ok(!/01\.01\.1980/.test(json), 'JSON doğum tarihi içermez')
  const hgb = parsed.rows.find(r => r.analyteCode === 'hgb')
  ok(hgb && hgb.valueText === '13,2', 'duplicate → ilk hemoglobin (13,2)')
  ok(hgb && hgb.unit === 'g/dL' && hgb.rangeText === '13,5-17,5', 'hgb unit + range')
  const vitd = parsed.rows.find(r => r.analyteCode === 'vitd')
  ok(vitd && vitd.labFlag === 'L' && vitd.valueText === '18,4', 'vitd L flag + değer')
  const tg = parsed.rows.find(r => r.analyteCode === 'tg')
  ok(tg && tg.labFlag === 'H', 'tg H flag')

  // ── PDF uçtan uca ──────────────────────────────────────────────────────
  const buf = buildPdf(['Hemoglobin 13,2 g/dL 13,5-17,5', 'Ferritin 22 ng/mL 15-150'])
  const ex = await extractPdfText(buf)
  eq(ex.pages, 1, 'PDF 1 sayfa')
  ok(/Hemoglobin/.test(ex.text) && /Ferritin/.test(ex.text), 'PDF metni çıkarıldı')
  const pdfParsed = parseReportText(ex.text)
  eq(pdfParsed.rows.length, 2, 'PDF → 2 satır')
  eq(pdfParsed.rows.map(r => r.analyteCode).sort(), ['ferritin', 'hgb'], 'PDF satırları hgb + ferritin')

  console.log(`labs-parse: ${checks} kontrol geçti`)
}

run().catch(e => { console.error(e); process.exit(1) })
