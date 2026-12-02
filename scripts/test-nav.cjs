/**
 * Navigasyon bilgi mimarisi + ana sayfa tahlil özeti.
 * Çalıştırma: node scripts/test-nav.cjs
 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { libPath } = require('./ts-harness.cjs')

const { NAV_TABS, NAV_ALL, isActiveRoute, routeLabel } = require(libPath('nav.ts'))
const { summarizeLatestReport } = require(libPath('labs/summary.ts'))

// ── Rotalar ──────────────────────────────────────────────────────────────
const appDir = path.join(__dirname, '..', 'src', 'app')
const routes = fs.readdirSync(appDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(appDir, entry.name, 'page.tsx')))
  .map(entry => `/${entry.name}`)
  .filter(route => route !== '/auth' && route !== '/onboarding')
assert.deepEqual(NAV_ALL.map(item => item.href).sort(), routes.sort())
console.log('PASS: Menü her uygulama rotasını tam bir kez içeriyor.')

assert.ok(NAV_TABS.length >= 4 && NAV_TABS.length <= 5)
assert.ok(NAV_TABS.every(tab => NAV_ALL.includes(tab)))
assert.ok(NAV_TABS.some(tab => tab.href === '/labs'))
console.log('PASS: Alt bar 4–5 sekme ve hepsi menüde de var.')

assert.equal(isActiveRoute('/labs', '/labs'), true)
assert.equal(isActiveRoute('/labs/1', '/labs'), true)
assert.equal(isActiveRoute('/labs-eski', '/labs'), false)
assert.equal(routeLabel('/settings'), 'Ayarlar')
assert.equal(routeLabel('/bilinmeyen'), 'LongevityAI')
for (const route of routes) assert.equal(NAV_ALL.filter(item => isActiveRoute(route, item.href)).length, 1)
console.log('PASS: Her rotada tek öğe etkin; benzer önek yanlış eşleşmiyor.')

// ── Tahlil özeti ─────────────────────────────────────────────────────────
const result = (analyteCode, interpretation) => ({ analyteCode, interpretation })
const report = (takenOn, createdAt, results) => ({ id: createdAt, takenOn, createdAt, results })

assert.equal(summarizeLatestReport([]), null)
assert.equal(summarizeLatestReport([report('2026-01-01', 'a', [])]), null)

const input = [
  report('2026-05-01', '2026-05-01T08:00Z', [result('eski', 'HH')]),
  report('2026-06-01', '2026-06-01T09:00Z', [
    result('a', 'N'), result('b', 'unknown'), result('c', 'H'), result('d', 'LL'), result('e', 'L'),
  ]),
  report('2026-06-01', '2026-06-01T08:00Z', [result('once', 'N')]),
]
const before = JSON.stringify(input)
const summary = summarizeLatestReport(input)
assert.equal(summary.takenOn, '2026-06-01')
assert.deepEqual([summary.total, summary.critical, summary.outside], [5, 1, 2])
assert.deepEqual(summary.shown.map(item => item.analyteCode), ['d', 'c', 'e'])
assert.equal(JSON.stringify(input), before)
console.log('PASS: Son rapor seçiliyor; kritik ve aralık dışı önce, girdi değişmiyor.')
console.log('ALL PASS: nav')
