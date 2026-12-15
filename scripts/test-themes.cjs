/**
 * Tema testi — "Eczacı defteri": yalnız 2 tema (açık varsayılan + koyu) ve
 * eski 10 tema id'sinin göçü.
 * Çalıştırma: node scripts/test-themes.cjs
 *
 * Kaynak: docs/superpowers/plans/2026-12-15-eczane-defteri.md (Faz 2 / Task 8)
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')

const { THEMES, DEFAULT_THEME, normalizeThemeId } = require(libPath('themes.ts'))

// ── Tema listesi ────────────────────────────────────────────────────────
assert.equal(THEMES.length, 2, 'yalnız 2 tema olmalı')
assert.deepEqual(THEMES.map(t => t.id), ['light', 'dark'])
assert.deepEqual(THEMES.map(t => t.mode), ['light', 'dark'])
assert.deepEqual(THEMES.map(t => t.name), ['Açık', 'Koyu'])
assert.equal(DEFAULT_THEME, 'light')
for (const t of THEMES) {
  assert.equal(t.preview.length, 4)
  for (const c of t.preview) assert.match(c, /^#[0-9A-F]{6}$/i)
}
console.log('PASS: 2 tema (Açık, Koyu), varsayılan açık.')

// ── Göç eşlemesi ────────────────────────────────────────────────────────
const LEGACY_LIGHT = ['kagit', 'kum', 'nane', 'lavanta']
const LEGACY_DARK = ['indigo', 'zeytin', 'venedik', 'okyanus', 'erik', 'narenciye']
for (const id of LEGACY_LIGHT) assert.equal(normalizeThemeId(id), 'light', id)
for (const id of LEGACY_DARK) assert.equal(normalizeThemeId(id), 'dark', id)
assert.equal(normalizeThemeId('light'), 'light')
assert.equal(normalizeThemeId('dark'), 'dark')
for (const junk of [null, undefined, '', 'bilinmeyen', 'DARK ', '{"x":1}']) {
  assert.equal(normalizeThemeId(junk), DEFAULT_THEME, String(junk))
}
console.log('PASS: eski 10 tema id\'si light/dark\'a, bilinmeyen değer varsayılana düşüyor.')

// ── CSS: yalnız :root (açık) + [data-theme="dark"] ─────────────────────
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8')
const themeBlocks = [...css.matchAll(/\[data-theme="([^"]+)"\]/g)].map(m => m[1])
// [data-theme="light"] yalnız :root ile aynı bloğun seçicisi olarak (önizleme alt ağacı için) izinli
assert.deepEqual([...new Set(themeBlocks)].sort(), ['dark', 'light'], 'globals.css içinde yalnız açık + koyu tema olmalı')
const root = css.match(/:root,\s*\[data-theme="light"\]\s*\{([^}]*)\}/)[1]
assert.match(root, /color-scheme:\s*light/)
assert.match(root, /--bg:\s*#FBFAF7/i)
const dark = css.match(/\[data-theme="dark"\]\s*\{([^}]*)\}/)[1]
assert.match(dark, /color-scheme:\s*dark/)
assert.match(dark, /--bg:\s*#121614/i)
assert.doesNotMatch(css, /--serif|Fraunces|DM Sans/)
assert.match(css, /font-family:\s*'IBM Plex Sans'/)
assert.match(css, /\.num\s*\{[^}]*'IBM Plex Mono'[^}]*tabular-nums/)
// Önizleme renkleri gerçek token'larla aynı (bg, surface, primary, text)
const tok = (block, name) => block.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))[1].toUpperCase()
for (const [t, block] of [[THEMES[0], root], [THEMES[1], dark]]) {
  assert.deepEqual(t.preview.map(c => c.toUpperCase()), ['bg', 'surface', 'primary', 'text'].map(n => tok(block, n)), `${t.id} önizlemesi`)
}
console.log('PASS: globals.css yalnız açık (:root) + koyu bloğu taşıyor; IBM Plex; önizleme = token.')

// ── layout.tsx: font linki + erken tema betiği göçle tutarlı ───────────
const layout = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'layout.tsx'), 'utf8')
assert.match(layout, /IBM\+Plex\+Sans:wght@400;500;600/)
assert.match(layout, /IBM\+Plex\+Mono:wght@500/)
assert.doesNotMatch(layout, /Fraunces|DM\+Sans/)
// Erken betik eski koyu id listesini themes.ts'ten alır (elle kopya değil)
assert.match(layout, /import \{ LEGACY_DARK \} from "@\/lib\/themes"/)
assert.match(layout, /JSON\.stringify\(LEGACY_DARK\)/)
const themesMod = require(libPath('themes.ts'))
assert.deepEqual([...themesMod.LEGACY_DARK].sort(), [...LEGACY_DARK].sort())
assert.deepEqual([...themesMod.LEGACY_LIGHT].sort(), [...LEGACY_LIGHT].sort())
// Erken betiğin eşlemesini gerçekten çalıştır: normalizeThemeId ile aynı sonucu vermeli
const tpl = layout.match(/__html: `(.*?)` \}\}/)[1].replace('${JSON.stringify(LEGACY_DARK)}', JSON.stringify(themesMod.LEGACY_DARK))
for (const stored of [...LEGACY_DARK, ...LEGACY_LIGHT, 'light', 'dark', 'bilinmeyen', null]) {
  let applied = null
  const fakeDoc = { documentElement: { setAttribute: (_k, v) => { applied = v } } }
  const fakeStorage = { getItem: () => stored }
  new Function('localStorage', 'document', tpl)(fakeStorage, fakeDoc)
  if (stored === null) assert.equal(applied, null)
  else assert.equal(applied, normalizeThemeId(stored), `erken betik: ${stored}`)
}

// theme-selector göçü normalize fonksiyonuyla yapıyor
const selector = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'theme-selector.tsx'), 'utf8')
assert.match(selector, /normalizeThemeId/)
console.log('PASS: layout IBM Plex yüklüyor; erken betik ve seçici aynı göçü uyguluyor.')
