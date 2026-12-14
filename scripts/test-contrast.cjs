/**
 * Kontrast testi — WCAG 2.x göreli parlaklık oranı, saf fonksiyonla.
 * Çalıştırma: node scripts/test-contrast.cjs
 *
 * Kapsam (Faz 1 / Task 5): sohbet ekranının kullandığı token çiftleri her temada
 * okunur olmalı. Tasarım denetimi sohbet uyarısını ≈2.9:1 (10px, %50 opak)
 * ölçmüştü; hedef 12px ve ≥ 4.5:1. Faz 2'de (Task 8) tüm token çiftlerine
 * genişletilecek.
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

// ── WCAG yardımcıları ───────────────────────────────────────────────────
function parseHex(hex) {
  let h = hex.trim().replace(/^#/, '')
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split('').map(c => c + c).join('')
  if (h.length === 8) h = h.slice(0, 6)
  assert.ok(/^[0-9a-f]{6}$/i.test(h), `geçersiz renk: ${hex}`)
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
}
function channel(c) {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
function luminance(rgb) {
  const [r, g, b] = rgb.map(channel)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a, b) {
  const la = luminance(typeof a === 'string' ? parseHex(a) : a)
  const lb = luminance(typeof b === 'string' ? parseHex(b) : b)
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}
/** CSS color-mix(in srgb, a p%, b) */
function mix(a, b, p) {
  const A = parseHex(a)
  const B = parseHex(b)
  return A.map((v, i) => Math.round(v * p + B[i] * (1 - p)))
}

// Bilinen değerler: formül doğru mu?
assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.01)
assert.ok(Math.abs(contrast('#777777', '#ffffff') - 4.48) < 0.01)
assert.equal(contrast('#123456', '#123456'), 1)

// ── Tema token'ları (globals.css) ───────────────────────────────────────
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8')
const themes = {}
for (const m of css.matchAll(/(:root|\[data-theme="([a-z]+)"\])\s*\{([^}]*)\}/g)) {
  const id = m[2] ?? 'default'
  const vars = {}
  for (const v of m[3].matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) vars[v[1]] = v[2]
  themes[id] = vars
}
const ids = Object.keys(themes)
assert.ok(ids.length >= 2, 'tema blokları bulunamadı')

const failures = []
let checks = 0
function need(id, label, ratio, min) {
  checks++
  if (ratio < min) failures.push(`${id}: ${label} = ${ratio.toFixed(2)}:1 (< ${min})`)
}

// Sohbet ekranının gerçekten kullandığı çiftler (src/components/chat.css)
const USER_BUBBLE_MIX = 0.14 // color-mix(in srgb, var(--primary) 14%, var(--surface))
for (const id of ids) {
  const t = { ...themes.default, ...themes[id] }
  for (const key of ['text', 'text-2', 'bg', 'surface', 'primary']) assert.ok(t[key], `${id}: --${key} yok`)
  need(id, 'kısa uyarı (--text-2 / --bg)', contrast(t['text-2'], t.bg), 4.5)
  need(id, 'yardımcı metin (--text-2 / --surface)', contrast(t['text-2'], t.surface), 4.5)
  need(id, 'asistan yanıtı (--text / --bg)', contrast(t.text, t.bg), 4.5)
  need(id, 'kullanıcı balonu (--text / primary %14 + surface)', contrast(parseHex(t.text), mix(t.primary, t.surface, USER_BUBBLE_MIX)), 4.5)
  need(id, 'gönder ikonu (--surface / --primary, UI)', contrast(t.surface, t.primary), 3)
}

// chat.css gerçekten bu çiftleri kullanıyor mu? (test ile CSS ayrışmasın)
const chatCss = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'chat.css'), 'utf8')
const rule = sel => {
  const m = chatCss.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))
  assert.ok(m, `chat.css içinde ${sel} kuralı yok`)
  return m[1]
}
const disclaimer = rule('.chat-disclaimer')
assert.match(disclaimer, /font-size:\s*12px/)
assert.match(disclaimer, /color:\s*var\(--text-2\)/)
assert.doesNotMatch(disclaimer, /opacity/)
assert.match(rule('.chat-bubble-user'), /color-mix\(in srgb, var\(--primary\) 14%, var\(--surface\)\)/)
assert.match(rule('.chat-send'), /background:\s*var\(--primary\)/)
checks += 5

if (failures.length) console.error('Kontrast yetersiz:\n' + failures.join('\n'))
assert.equal(failures.length, 0, 'kontrast eşikleri sağlanmıyor')
console.log(`contrast: ${ids.length} tema, ${checks} kontrol geçti`)
