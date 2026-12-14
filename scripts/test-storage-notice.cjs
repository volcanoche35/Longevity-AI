/**
 * src/lib/storage-notice.ts sözleşme testleri + depolama cümlesi tutarlılığı.
 * Çalıştırma: node scripts/test-storage-notice.cjs
 *
 * Neden: aynı uygulama demo modda "güvenli bulutta (Supabase)" ve "yalnız bu
 * cihazda" cümlelerini aynı anda gösteriyordu (tasarım denetimi P1-3). Depolama
 * cümlesi tek kaynaktan (storageNotice) gelmeli; bileşenlerde sabit kopya kalmamalı.
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')

const { storageNotice, storageMode } = require(libPath('storage-notice.ts'))

let checks = 0
const ok = (cond, msg) => { assert.ok(cond, msg); checks++ }

// ── 1. Üç mod, üç sabit cümle ────────────────────────────────────────────
ok(storageNotice('demo') === 'Test sürümü · kayıtlar bu cihazda tutulur.')
ok(storageNotice('remote') === 'Kayıtlar güvenli hesabında (Supabase) saklanır.')
ok(storageNotice('local') === 'Kayıtlar yalnız bu cihazda tutulur.')
// Demo ve yerel modda bulut iddiası yok
ok(!/supabase|bulut/i.test(storageNotice('demo')))
ok(!/supabase|bulut/i.test(storageNotice('local')))

// ── 2. Mod seçimi: demo her zaman önce gelir ─────────────────────────────
ok(storageMode(false, true) === 'demo')
ok(storageMode(true, true) === 'demo')
ok(storageMode(true, false) === 'remote')
ok(storageMode(false, false) === 'local')

// ── 3. Bileşenler cümleyi tek kaynaktan alır; çelişen sabit kopya yok ────
const root = path.join(__dirname, '..', 'src')
const files = [
  'components/profile-editor.tsx',
  'components/wellness-panel.tsx',
  'app/dashboard/page.tsx',
]
const forbidden = [
  /güvenli kayıt/i,
  /güvenli bulutta/i,
  /yalnız bu cihazda tutulur/i,
  /uygulamaya kaydedilir/i,
  /cihaz verisi/i,
  /güvenli saklanır/i,
]
for (const rel of files) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  ok(/storageNotice\(/.test(src), `${rel} storageNotice() kullanmalı`)
  for (const re of forbidden) ok(!re.test(src), `${rel} sabit depolama cümlesi içeriyor: ${re}`)
}

// Dashboard: alt bilgideki iki gizlilik paragrafı → tek "Verilerin nerede?" linki
const dash = fs.readFileSync(path.join(root, 'app/dashboard/page.tsx'), 'utf8')
ok(!/dv-privacy/.test(dash), 'dashboard gizlilik paragrafları kalkmalı')
ok(/href="\/information"[^>]*>\s*Verilerin nerede\?/.test(dash), 'dashboard tek "Verilerin nerede?" linki göstermeli')

console.log(`storage-notice: ${checks} assertion geçti`)
