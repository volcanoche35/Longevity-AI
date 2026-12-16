/**
 * Yaşayan Bugün (three.js) — saf palet fonksiyonları + statik sözleşme kontrolleri.
 * Çalıştırma: node scripts/test-three-hero.cjs
 *
 * Tarayıcı/WebGL yok: renk çözümü, uniform dönüşümleri ve paralaks hesabı saf
 * fonksiyonlarda (src/lib/three/palette.ts) test edilir; bileşenlerin düşme
 * yolları (reduced-motion, görünmezlik, WebGL yok, dinamik yükleme) kaynak
 * metninden doğrulanır.
 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { libPath } = require('./ts-harness.cjs')

const ROOT = path.join(__dirname, '..')
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const near = (actual, expected, msg) => {
  assert.equal(actual.length, expected.length, msg)
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-3, `${msg}: [${actual}] ≠ [${expected}]`))
}

const palette = require(libPath('three/palette.ts'))
const {
  parseCssColor, resolveThreeColors, boolUniform, toneVar, parallaxTarget, lerp,
  progressUniform, FALLBACK_PALETTE, AURA_MAX_ALPHA, PARALLAX_MAX,
} = palette

// ── hex / rgb → [r,g,b] 0..1 ──────────────────────────────────────────
near(parseCssColor('#2E7D71'), [46 / 255, 125 / 255, 113 / 255], '#RRGGBB')
near(parseCssColor('  #fff '), [1, 1, 1], '#RGB + boşluk')
near(parseCssColor('#00000080'), [0, 0, 0], '#RRGGBBAA alfası yok sayılır')
near(parseCssColor('rgb(255, 0, 51)'), [1, 0, 0.2], 'rgb(virgül)')
near(parseCssColor('rgb(255 128 0 / .5)'), [1, 128 / 255, 0], 'rgb(boşluk / alfa)')
near(parseCssColor('rgba(0,255,0,0.3)'), [0, 1, 0], 'rgba')
for (const bad of ['', null, undefined, 'red', '#12', '#ggg', 'rgb(1,2)', 'var(--primary)', 'rgb(300, 0, 0)']) {
  assert.equal(parseCssColor(bad), null, `geçersiz: ${String(bad)}`)
}
console.log('PASS: parseCssColor (hex 3/6/8, rgb/rgba, geçersiz → null)')

// ── tema token'ları → aura renkleri (fallback'li) ─────────────────────
assert.equal(toneVar('morning'), '--t-morning')
assert.equal(toneVar('night'), '--t-night')
let c = resolveThreeColors({ primary: '#2E7D71', tone: ' #68479A' }, { theme: 'light', tone: 'evening' })
near(c.a, [46 / 255, 125 / 255, 113 / 255], 'uColorA = --primary')
near(c.b, [0x68 / 255, 0x47 / 255, 0x9a / 255], 'uColorB = zaman tonu')
// Okunamayan değişken → tema + ton fallback'i
c = resolveThreeColors({ primary: '', tone: 'bozuk' }, { theme: 'dark', tone: 'morning' })
near(c.a, parseCssColor(FALLBACK_PALETTE.dark.primary), 'koyu fallback primary')
near(c.b, parseCssColor(FALLBACK_PALETTE.dark.morning), 'koyu fallback morning')
c = resolveThreeColors({}, { theme: 'light', tone: 'night' })
near(c.a, parseCssColor(FALLBACK_PALETTE.light.primary), 'açık fallback primary')
near(c.b, parseCssColor(FALLBACK_PALETTE.light.night), 'açık fallback night')
// Fallback paleti globals.css token'larıyla aynı (sapma = tema değişince sıçrama)
const globals = read('src/app/globals.css').replace(/\/\*[\s\S]*?\*\//g, '')
const tokenOf = (theme, name) => {
  const block = globals.match(new RegExp(`\\[data-theme="${theme}"\\][^{]*\\{([^}]*)\\}`))[1]
  return block.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1].toUpperCase()
}
for (const theme of ['light', 'dark']) {
  assert.equal(FALLBACK_PALETTE[theme].primary.toUpperCase(), tokenOf(theme, 'primary'), `${theme} primary`)
  for (const tone of ['morning', 'midday', 'evening', 'night']) {
    assert.equal(FALLBACK_PALETTE[theme][tone].toUpperCase(), tokenOf(theme, `t-${tone}`), `${theme} ${tone}`)
  }
}
console.log('PASS: resolveThreeColors (token → 0..1, fallback = globals.css)')

// ── uniform dönüşümleri ───────────────────────────────────────────────
assert.equal(boolUniform(true), 1)
assert.equal(boolUniform(false), 0)
assert.equal(progressUniform(50), 0.5)
assert.equal(progressUniform(-10), 0)
assert.equal(progressUniform(140), 1)
assert.equal(progressUniform(Number.NaN), 0)
assert.ok(AURA_MAX_ALPHA > 0 && AURA_MAX_ALPHA <= 0.55, 'alfa ≤ 0.55')
assert.equal(PARALLAX_MAX, 0.15)
const rect = { left: 100, top: 50, width: 200, height: 100 }
near(parallaxTarget(200, 100, rect), [0, 0], 'merkez → 0')
near(parallaxTarget(300, 50, rect), [0.15, 0.15], 'sağ üst köşe → +0.15 (y yukarı +)')
near(parallaxTarget(100, 150, rect), [-0.15, -0.15], 'sol alt köşe → -0.15')
near(parallaxTarget(9999, -9999, rect), [0.15, 0.15], 'kutu dışı kırpılır')
near(parallaxTarget(10, 10, { left: 0, top: 0, width: 0, height: 0 }), [0, 0], 'sıfır boyut → 0')
assert.equal(lerp(0, 10, 0.25), 2.5)
assert.equal(lerp(4, 4, 0.5), 4)
console.log('PASS: uniform dönüşümleri (bool, ilerleme, paralaks ±0.15, lerp)')

// ── shader kaynağı: iki renk, düşük alfa, vignette, gren; neon yok ────
const shader = require(libPath('three/aura-shader.ts'))
for (const u of ['uTime', 'uProgress', 'uPointer', 'uReduced', 'uColorA', 'uColorB']) {
  assert.ok(shader.AURA_FRAGMENT.includes(`uniform`) && shader.AURA_FRAGMENT.includes(u), `fragment ${u}`)
}
assert.ok(/fbm|noise/.test(shader.AURA_FRAGMENT), 'gürültü tabanlı mürekkep bulutu')
assert.ok(/uMaxAlpha/.test(shader.AURA_FRAGMENT), 'alfa üst sınırı uniform')
assert.ok(/vig/.test(shader.AURA_FRAGMENT) && /grain/.test(shader.AURA_FRAGMENT), 'vignette + gren')
assert.ok(/gl_Position\s*=\s*vec4\(position\.xy/.test(shader.AURA_VERTEX), 'tam kaplayan düzlem (kamera bağımsız)')
console.log('PASS: aura shader sözleşmesi')

// ── statik kontroller: hero-aura ──────────────────────────────────────
const hero = read('src/components/three/hero-aura.tsx')
assert.ok(/^'use client'/.test(hero), "hero-aura 'use client' ile başlar")
assert.ok(/@react-three\/fiber/.test(hero) && /<Canvas\b/.test(hero), 'R3F Canvas')
assert.ok(/dpr=\{\[1, 1\.5\]\}/.test(hero), 'dpr [1, 1.5]')
assert.ok(/alpha: true/.test(hero) && /antialias: false/.test(hero) && /powerPreference: 'low-power'/.test(hero), 'gl seçenekleri')
assert.ok(/prefers-reduced-motion: reduce/.test(hero), 'reduced-motion dinlenir')
assert.ok(/IntersectionObserver/.test(hero), 'görünmezken durur (IntersectionObserver)')
assert.ok(/visibilitychange/.test(hero) && /document\.hidden/.test(hero), 'sekme gizliyken durur')
assert.ok(/frameloop=\{/.test(hero) && /'demand'/.test(hero) && /'always'/.test(hero), "frameloop 'always' ↔ 'demand'")
assert.ok(/MutationObserver/.test(hero) && /data-theme/.test(hero), 'tema değişince renkler yeniden okunur')
assert.ok(/getComputedStyle/.test(hero), 'renkler CSS token\'larından')
assert.ok(/webgl/.test(hero) && /return null/.test(hero), 'WebGL yoksa çizmez')
assert.ok(/getDerivedStateFromError|componentDidCatch/.test(hero), 'R3F hatası için error boundary')
assert.ok(/aria-hidden/.test(hero), 'dekoratif katman aria-hidden')
assert.ok(!/style=\{\{/.test(hero), 'inline style yok')

// ── statik kontroller: dashboard dinamik yükleme ──────────────────────
const dash = read('src/app/dashboard/page.tsx')
assert.ok(/dynamic\(\s*\(\)\s*=>\s*import\('@\/components\/three\/hero-aura'\)\s*,\s*\{\s*ssr:\s*false\s*\}\s*\)/.test(dash), "hero-aura dynamic(..., { ssr: false })")
assert.ok(!/from '@\/components\/three\/hero-aura'/.test(dash), 'hero-aura statik import edilmez')
assert.ok(/<HeroAura\b/.test(dash), 'hero sahnesi Bugün ekranında')
// three yalnız Bugün ekranında + menü orb'unda; başka sayfa statik import etmez
const SRC = path.join(ROOT, 'src')
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, out)
    else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(full)
  }
  return out
}
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, 'utf8')
  const relFile = path.relative(ROOT, file)
  if (/from ['"](?:three|@react-three\/fiber)['"]/.test(text)) {
    assert.ok(relFile.startsWith(path.join('src', 'components', 'three')) || relFile.startsWith(path.join('src', 'lib', 'three')),
      `three/R3F statik importu yalnız src/components/three içinde: ${relFile}`)
  }
}
console.log('PASS: hero-aura sözleşmesi (client, dynamic ssr:false, düşme yolları)')

// ── statik kontroller: brand-orb ──────────────────────────────────────
const orb = read('src/components/three/brand-orb.tsx')
assert.ok(/^'use client'/.test(orb), "brand-orb 'use client'")
assert.ok(!/from ['"]three['"]/.test(orb.replace(/import type[^\n]*/g, '')), "three statik import edilmez")
assert.ok(/import\('three'\)/.test(orb), "three dinamik import('three')")
assert.ok(/requestIdleCallback/.test(orb) && /setTimeout/.test(orb), 'boşta / gecikmeli yükleme')
assert.ok(/prefers-reduced-motion: reduce/.test(orb), 'reduced-motion → çizim yok')
assert.ok(/min-width: 1024px/.test(orb), 'yalnız masaüstü yan menü')
assert.ok(/\.dispose\(\)/.test(orb) && /forceContextLoss/.test(orb), 'unmount temizliği')
assert.ok(/aria-hidden/.test(orb), 'orb dekoratif')
const nav = read('src/components/app-nav.tsx')
assert.ok(/<BrandOrb\b/.test(nav) && /<BrandMark\b/.test(nav), 'yan menüde orb + statik SVG yedeği')
console.log('PASS: brand-orb sözleşmesi (dinamik three, reduced-motion, temizlik)')

// ── kart spotlight ────────────────────────────────────────────────────
const css = read('src/components/dashboard-v3.css')
assert.ok(/\.dv-card::before\s*\{[^}]*radial-gradient\(220px circle at var\(--mx, 50%\) var\(--my, 0%\)/.test(css), 'spotlight katmanı')
assert.ok(/--mx/.test(dash) && /--my/.test(dash) && /pointerType/.test(dash), 'işaretçi konumu --mx/--my (yalnız fare)')
console.log('PASS: kart spotlight')
console.log('ALL PASS: three-hero')
