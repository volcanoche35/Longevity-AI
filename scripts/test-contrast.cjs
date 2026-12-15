/**
 * Kontrast testi — WCAG 2.x göreli parlaklık oranı, saf fonksiyonla.
 * Çalıştırma: node scripts/test-contrast.cjs
 *
 * Kapsam: açık (:root) + koyu ([data-theme="dark"]) paletin ana çiftleri, değerler
 * doğrudan src/app/globals.css'ten okunur. Metin ≥ 4.5:1, UI bileşeni ≥ 3:1.
 * Faz 1 / Task 5: sohbet ekranının çiftleri; Faz 2 / Task 8: tüm token seti.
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

// Bilinen değerler: formül doğru mu?
assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.01)
assert.ok(Math.abs(contrast('#777777', '#ffffff') - 4.48) < 0.01)
assert.equal(contrast('#123456', '#123456'), 1)

// ── Tema token'ları (globals.css — elle kopya değil, gerçek CSS) ───────
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
function block(selectorRe, label) {
  const m = css.match(new RegExp(selectorRe + '\\s*\\{([^}]*)\\}'))
  assert.ok(m, `globals.css içinde ${label} bloğu yok`)
  const vars = {}
  for (const v of m[1].matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) vars[v[1]] = v[2]
  return vars
}
const themes = {
  light: block(':root,\\s*\\[data-theme="light"\\]', ':root (açık)'),
  dark: block('\\[data-theme="dark"\\]', '[data-theme="dark"]'),
}
// Tasarım raporu §3.2 değerleri CSS'te mi? (yanlışlıkla eski palet kalmasın)
assert.equal(themes.light.bg.toUpperCase(), '#F5F2EB')
assert.equal(themes.dark.bg.toUpperCase(), '#0F1412')
const ids = Object.keys(themes)

const failures = []
const notes = []
let checks = 0
function need(id, label, ratio, min) {
  checks++
  if (ratio < min) failures.push(`${id}: ${label} = ${ratio.toFixed(2)}:1 (< ${min})`)
}

const TEXT = 4.5
const UI = 3
const REQUIRED = ['bg', 'surface', 'surface-2', 'input-bg', 'line', 'line-strong', 'input-border', 'primary', 'primary-strong', 'primary-soft', 'on-primary',
  't-morning', 't-morning-soft', 't-midday', 't-midday-soft', 't-evening', 't-evening-soft', 't-night', 't-night-soft', 't-other', 't-other-soft',
  'alert-soft', 'warn-soft', 'info-soft',
  'text', 'text-2', 'text-3', 'placeholder', 'nav-text', 'amber', 'warn', 'alert', 'magenta', 'electric', 'grade-a', 'grade-b', 'grade-c']
for (const id of ids) {
  const t = themes[id]
  for (const key of REQUIRED) assert.ok(t[key], `${id}: --${key} yok`)
  const c = (a, b) => contrast(t[a], t[b])

  // Metin çiftleri (≥ 4.5)
  need(id, 'text / bg', c('text', 'bg'), TEXT)
  need(id, 'text / surface', c('text', 'surface'), TEXT)
  need(id, 'text / surface-2', c('text', 'surface-2'), TEXT)
  need(id, 'text-2 / surface', c('text-2', 'surface'), TEXT)
  need(id, 'text-2 / bg', c('text-2', 'bg'), TEXT)
  need(id, 'text-3 / surface', c('text-3', 'surface'), TEXT)
  need(id, 'text-3 / bg', c('text-3', 'bg'), TEXT)
  need(id, 'nav-text / surface', c('nav-text', 'surface'), TEXT)
  need(id, 'primary / surface (bağlantı, çip)', c('primary', 'surface'), TEXT)
  need(id, 'primary / surface-2 (işaretli satır)', c('primary', 'surface-2'), TEXT)
  // v3: zemin (--bg) üstündeki bağlantı metni --primary-strong'dur; --primary zeminde yalnız grafik/UI.
  need(id, 'primary-strong / bg (zemin üstü bağlantı)', c('primary-strong', 'bg'), TEXT)
  need(id, 'primary-strong / surface', c('primary-strong', 'surface'), TEXT)
  need(id, 'primary-strong / primary-soft (aktif sekme, seçili çip)', c('primary-strong', 'primary-soft'), TEXT)
  need(id, 'text / surface-2', c('text', 'surface-2'), TEXT)
  need(id, 'text-2 / surface-2 (işaretli satır adı)', c('text-2', 'surface-2'), TEXT)
  need(id, 'text-3 / surface-2', c('text-3', 'surface-2'), TEXT)
  // Renk kodlu saat dilimleri + anlam tonları: ton metni kendi yumuşak zemininde ve kartta
  for (const tone of ['morning', 'midday', 'evening', 'night', 'other']) {
    need(id, `t-${tone} / t-${tone}-soft`, c(`t-${tone}`, `t-${tone}-soft`), TEXT)
    need(id, `t-${tone} / surface`, c(`t-${tone}`, 'surface'), TEXT)
    need(id, `text / t-${tone}-soft`, c('text', `t-${tone}-soft`), TEXT)
  }
  need(id, 'alert / alert-soft', c('alert', 'alert-soft'), TEXT)
  need(id, 'warn / warn-soft', c('warn', 'warn-soft'), TEXT)
  need(id, 'electric / info-soft', c('electric', 'info-soft'), TEXT)
  need(id, 'text / alert-soft', c('text', 'alert-soft'), TEXT)
  need(id, 'text / warn-soft', c('text', 'warn-soft'), TEXT)
  // Seçili çip / doz toplamı / seçili seçenek: primary metin, tonsuz zemin (açıkta primary/bg zaten 4.69;
  // %4 ton bile 4.5 altına iter). --primary-soft yalnız --text taşıyan yumuşak zemindir.
  notes.push(`${id}: primary / primary-soft = ${c('primary', 'primary-soft').toFixed(2)}:1 — primary-soft üstünde primary metin kullanma`)
  need(id, 'text / primary-soft', c('text', 'primary-soft'), TEXT)
  need(id, 'on-primary / primary (buton yazısı)', c('on-primary', 'primary'), TEXT)
  need(id, 'on-primary / magenta (silme butonu)', c('on-primary', 'magenta'), TEXT)
  for (const k of ['amber', 'warn', 'alert', 'magenta', 'electric', 'grade-a', 'grade-b', 'grade-c']) {
    need(id, `${k} / surface`, c(k, 'surface'), TEXT)
    need(id, `${k} / bg`, c(k, 'bg'), TEXT)
  }
  need(id, 'asistan yanıtı (text / bg)', c('text', 'bg'), TEXT)
  need(id, 'kullanıcı balonu (on-primary / primary)', c('on-primary', 'primary'), TEXT)

  // UI bileşenleri / anlamlı grafik (≥ 3)
  need(id, 'odak halkası / ilerleme halkası (primary / bg, UI)', c('primary', 'bg'), UI)
  need(id, 'ilerleme halkası (primary / surface, UI)', c('primary', 'surface'), UI)
  need(id, 'input kenarı (input-border / input-bg, UI)', c('input-border', 'input-bg'), UI)
  need(id, 'input kenarı (input-border / surface, UI)', c('input-border', 'surface'), UI)
  need(id, 'gönder ikonu (surface / primary, UI)', c('surface', 'primary'), UI)
  need(id, 'ikon (text-3 / surface, UI)', c('text-3', 'surface'), UI)
  need(id, 'placeholder / input-bg (ipucu, UI)', c('placeholder', 'input-bg'), UI)

  // Bilinçli istisna: --line / --line-strong ayraç ve dekoratif çerçevedir (bilgi taşımaz).
  // v3'te input kenarı (--input-border) artık 3:1'i sağlar (yukarıda). Ayraçlar geriye gitmesin
  // diye alt sınır 1.2, gerçek oran rapora yazılır.
  for (const [a, b] of [['line', 'surface'], ['line-strong', 'surface']]) {
    checks++
    const r = c(a, b)
    if (r < 1.2) failures.push(`${id}: ${a} / ${b} = ${r.toFixed(2)}:1 (< 1.2)`)
    notes.push(`${id}: ${a} / ${b} = ${r.toFixed(2)}:1 (UI 3:1 altında — bilinçli istisna)`)
  }
}
// Kullanıcının açıkça istediği çift: açık temada beyaz / primary
need('light', 'beyaz / primary', contrast('#FFFFFF', themes.light.primary), TEXT)

// PDF raporu (lib/report/build-svg.ts) CSS değişkeni çözemez; baskı paleti açık token'lardan gelmeli
{
  const svgSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'report', 'build-svg.ts'), 'utf8')
  const palette = svgSrc.match(/const C = \{([^}]*)\}/)[1]
  const lightValues = new Set(Object.values(themes.light).map(v => v.toUpperCase()))
  const PRINT_ONLY = new Set(['#FFF4DC']) // rapor §3.2 --warn-bg (yalnız baskıda)
  for (const m of palette.matchAll(/(\w+):\s*'(#[0-9a-fA-F]{6})'/g)) {
    checks++
    const v = m[2].toUpperCase()
    if (!lightValues.has(v) && !PRINT_ONLY.has(v)) failures.push(`rapor paleti: C.${m[1]} = ${v} açık temada token değil`)
  }
  const C = Object.fromEntries([...palette.matchAll(/(\w+):\s*'(#[0-9a-fA-F]{6})'/g)].map(m => [m[1], m[2]]))
  need('rapor', 'ink / beyaz', contrast(C.ink, '#FFFFFF'), TEXT)
  need('rapor', 'faint / beyaz', contrast(C.faint, '#FFFFFF'), TEXT)
  need('rapor', 'faint / warnBg', contrast(C.faint, C.warnBg), TEXT)
  need('rapor', 'muted / headerBg', contrast(C.muted, C.headerBg), TEXT)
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
assert.match(rule('.chat-bubble-user'), /background:\s*var\(--primary\)/)
assert.match(rule('.chat-bubble-user'), /color:\s*var\(--on-primary\)/)
assert.match(rule('.chat-send'), /background:\s*var\(--primary\)/)
checks += 5

if (failures.length) console.error('Kontrast yetersiz:\n' + failures.join('\n'))
assert.equal(failures.length, 0, 'kontrast eşikleri sağlanmıyor')
for (const n of notes) console.log('  not: ' + n)
console.log(`contrast: ${ids.length} tema, ${checks} kontrol geçti`)
