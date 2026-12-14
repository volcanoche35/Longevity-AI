/**
 * Emoji yasağı: src/**\/*.{ts,tsx} içinde emoji / piktografik sembol bulunmaz.
 * Çalıştırma: node scripts/test-no-emoji.cjs
 *
 * Neden: işletim sistemi emojileri platforma göre farklı çizilir ve arayüzde
 * "AI üretimi" hissini en çok artıran işarettir (tasarım denetimi P1-1).
 * İkonlar tek setten gelir: lucide-react, src/components/icon.tsx üzerinden.
 * src/lib/_archive/ kapsam dışıdır (dokunulmaz arşiv).
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

const SRC = path.join(__dirname, '..', 'src')
const SKIP_DIRS = new Set([path.join(SRC, 'lib', '_archive')])

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(full)) walk(full, out)
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

// Extended_Pictographic: emoji ve piktograflar (☀ ⚡ ⚠ 💊 …).
// Ek olarak ikon yerine kullanılan dekoratif semboller: ✦ ✓ ✕ ✗ ➤ ★ ☆ ● ◆ ▸ ▶ ◀
// Tipografik oklar (U+2190–U+21FF: → ↔ ↓ ↑) metin karakteridir, emoji sayılmaz.
const EMOJI = /(?![←-⇿])(?:\p{Extended_Pictographic}|[✀-➿]|[☀-⛿]|[\u{1F000}-\u{1FAFF}]|[️‍]|[✦★☆●◆▸▶◀])/u

// Dedektörün kendisi doğru çalışıyor mu?
assert.ok(EMOJI.test('💊'))
assert.ok(EMOJI.test('⚠️'))
assert.ok(EMOJI.test('✦'))
assert.ok(EMOJI.test('➤'))
assert.ok(!EMOJI.test('Çinko · 25 mg → ≥ 4.5:1 — ‘tırnak’ “çift” … ± ↔ ↓ ↑'))

const files = walk(SRC)
assert.ok(files.length > 50, 'kaynak dosyaları bulunamadı')

const hits = []
for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    const m = line.match(EMOJI)
    if (m) hits.push(`${path.relative(SRC, file)}:${i + 1}  ${m[0]}  ${line.trim().slice(0, 80)}`)
  })
}

if (hits.length) {
  console.error(`Emoji/piktograf bulundu (${hits.length} satır):\n` + hits.join('\n'))
}
assert.equal(hits.length, 0, 'src içinde emoji olmamalı')

// İkon sarmalayıcısı mevcut ve lucide-react'e bağlı
const iconSrc = fs.readFileSync(path.join(SRC, 'components', 'icon.tsx'), 'utf8')
assert.ok(/from 'lucide-react'/.test(iconSrc), 'icon.tsx lucide-react kullanmalı')
assert.ok(/strokeWidth\s*=\s*1\.5|strokeWidth:\s*1\.5|strokeWidth=\{1\.5\}/.test(iconSrc), 'varsayılan çizgi 1.5px olmalı')

console.log(`no-emoji: ${files.length} dosya tarandı, emoji yok`)
