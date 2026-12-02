/**
 * src/lib/labs/store.ts sözleşme testleri (spec Bölüm 6, Task 5).
 * Yerel mod (isRemoteMode false) test edilir; ağ/tarayıcı sahte.
 * Çalıştırma: node scripts/test-labs-store.cjs
 */
const assert = require('node:assert/strict')
const { installBrowser, libPath } = require('./ts-harness.cjs')

const NOW = new Date(2026, 9, 25, 12, 0, 0)
const TODAY = '2026-10-25'
const FUTURE = '2026-10-26'

async function main() {
  const browser = installBrowser()
  const s = require(libPath('labs/store.ts'))

  assert.equal(s.LABS_KEY, 'biotrack.labs.v1')
  assert.equal(s.LAB_CONSENT_VERSION, 'lab-1.0')
  assert.deepEqual(s.readLabReports(), [])

  const row = (o = {}) => ({ analyteCode: 'hgb', valueText: '13,2', unit: 'g/dL', rangeText: '13,5-17,5', ...o })
  const reject = input => {
    const r = s.validateReportInput(input, NOW)
    assert.equal(r.ok, false, `reddetmeliydi: ${JSON.stringify(input)}`)
    return r.errors
  }

  // gelecek tarih
  assert.ok(reject({ takenOn: FUTURE, consent: true, results: [row()] }).length > 0)
  // boş sonuç
  assert.ok(reject({ takenOn: TODAY, consent: true, results: [] }).length > 0)
  // rıza yok
  assert.ok(reject({ takenOn: TODAY, results: [row()] }).length > 0)
  // bilinmeyen belirteç
  assert.ok(reject({ takenOn: TODAY, consent: true, results: [row({ analyteCode: 'zzz' })] }).length > 0)

  // interpretation SUNUCUDA yeniden hesaplanır (istemci 'H' dese de aralığa göre 'N')
  const v = s.validateReportInput({ takenOn: TODAY, consent: true, results: [row({ valueText: '14', interpretation: 'H' })] }, NOW)
  assert.equal(v.ok, true)
  assert.equal(v.report.results[0].interpretation, 'N', 'interpretation sunucuda yeniden hesaplanmalı')

  // yerel kaydet
  const saved = await s.saveLabReportAsync({ takenOn: TODAY, consent: true, source: 'manual', results: [row()] }, NOW)
  assert.equal(saved.ok, true)
  assert.equal(s.readLabReports().length, 1)
  const id = saved.report.id

  // trend: farklı gün + farklı birim (g/L) → mixedUnits, tarih sıralı
  await s.saveLabReportAsync({ takenOn: '2026-10-20', consent: true, results: [row({ valueText: '13,0', unit: 'g/dL' })] }, new Date(2026, 9, 20, 12, 0, 0))
  await s.saveLabReportAsync({ takenOn: '2026-10-22', consent: true, results: [row({ valueText: '130', unit: 'g/L' })] }, new Date(2026, 9, 22, 12, 0, 0))
  const reports = s.readLabReports()
  assert.equal(reports.length, 3)
  const series = s.buildSeries(reports, 'hgb')
  assert.equal(series.points.length, 3)
  assert.deepEqual(series.points.map(p => p.takenOn), ['2026-10-20', '2026-10-22', '2026-10-25'])
  assert.equal(series.mixedUnits, true, 'g/dL + g/L → mixedUnits')

  // aynı birim → mixedUnits false
  const sameUnit = s.buildSeries([reports[2]], 'hgb')
  assert.equal(sameUnit.mixedUnits, false)

  // sil
  assert.equal((await s.deleteLabReportAsync(id)).ok, true)
  assert.equal(s.readLabReports().length, 2)

  // tümünü temizle
  assert.equal((await s.clearLabsAsync()).ok, true)
  assert.deepEqual(s.readLabReports(), [])

  // bozuk JSON çökmez
  browser.storage.setItem(s.LABS_KEY, '{bozuk')
  assert.deepEqual(s.readLabReports(), [])

  browser.uninstall()
  console.log('labs-store: OK')
}

main().then(
  () => console.log('ALL PASS: labs-store'),
  error => {
    console.error('FAIL:', error)
    process.exitCode = 1
  },
)
