/**
 * Tasarım lint'i — "Eczacı defteri" kurallarının makine denetimi.
 * Çalıştırma: node scripts/test-design-lint.cjs
 *
 * Kaynak: docs/superpowers/plans/2026-12-15-eczane-defteri.md (Global Constraints)
 * ve tasarım denetimi §2 (P2-1 parıltı/degrade, P2-3 sohbet, erişilebilirlik).
 * src/lib/_archive/ kapsam dışıdır.
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

const ROOT = path.join(__dirname, '..')
const SRC = path.join(ROOT, 'src')
const SKIP_DIRS = new Set([path.join(SRC, 'lib', '_archive')])

function walk(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(full)) walk(full, exts, out)
    } else if (exts.some(ext => entry.name.endsWith(ext))) {
      out.push(full)
    }
  }
  return out
}

/** CSS yorumlarını satır sayısını koruyarak boşaltır. */
function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
}

const rel = file => path.relative(ROOT, file)
const cssFiles = walk(SRC, ['.css']).map(file => ({ file, text: stripCssComments(fs.readFileSync(file, 'utf8')) }))
const tsxFiles = walk(SRC, ['.tsx']).map(file => ({ file, text: fs.readFileSync(file, 'utf8') }))
assert.ok(cssFiles.length >= 10 && tsxFiles.length >= 20, 'kaynak dosyaları bulunamadı')

const failures = []
let checks = 0

/** files içinde re'ye uyan her satırı ihlal olarak kaydeder. */
function forbid(rule, files, re) {
  for (const { file, text } of files) {
    text.split('\n').forEach((line, i) => {
      checks++
      if (re.test(line)) failures.push(`[${rule}] ${rel(file)}:${i + 1}  ${line.trim().slice(0, 110)}`)
    })
  }
}

// ── Task 4: parıltı, degrade, bulanıklık, sonsuz animasyon ──────────────
forbid('css/background-clip-text', cssFiles, /background-clip\s*:\s*text/i)
forbid('css/backdrop-filter', cssFiles, /backdrop-filter/i)
forbid('css/drop-shadow', cssFiles, /drop-shadow/i)
forbid('css/infinite', cssFiles, /\binfinite\b/i)
forbid('css/gradient', cssFiles, /(linear|radial|conic)-gradient/i)
forbid('css/blur', cssFiles, /blur\(/i)
forbid('css/text-shadow', cssFiles, /text-shadow/i)
// Parıltı = ofsetsiz bulanık gölge ("0 0 8px renk"). Odak halkası ("0 0 0 3px") serbest.
forbid('css/glow', cssFiles, /box-shadow\s*:(?:[^;]*,)?\s*(?:inset\s+)?0\s+0\s+[1-9]\d*(?:\.\d+)?px/i)

forbid('tsx/gradient', tsxFiles, /\bbg-gradient-|(linear|radial|conic)-gradient/)
forbid('tsx/bg-clip-text', tsxFiles, /\bbg-clip-text\b/)
forbid('tsx/backdrop', tsxFiles, /\bbackdrop-(blur|filter)|backdropFilter/)
forbid('tsx/blur', tsxFiles, /\bblur-(sm|md|lg|xl|2xl|3xl|\[)|\bdrop-shadow/)
forbid('tsx/infinite-animation', tsxFiles, /\banimate-(bounce|pulse|spin|ping)\b|animate-\[[^\]]*infinite/)

// Ruh hali halesi tamamen kalkar
checks++
if (fs.existsSync(path.join(SRC, 'components', 'mood-glow.tsx'))) failures.push('[mood-glow] src/components/mood-glow.tsx silinmeli')
forbid('mood-glow/usage', tsxFiles, /MoodGlow|mood-glow/)
forbid('mood-glow/css', cssFiles, /\.mood-glow|mg-aura|mg-breathe/)

// Marka işareti: tek statik SVG, currentColor, inline stil yok
{
  const brand = fs.readFileSync(path.join(SRC, 'components', 'brand-mark.tsx'), 'utf8')
  checks += 4
  if (!/<svg\b/.test(brand)) failures.push('[brand-mark] statik SVG olmalı')
  if (!/currentColor/.test(brand)) failures.push('[brand-mark] currentColor kullanmalı')
  if (/style=\{/.test(brand)) failures.push('[brand-mark] inline style olmamalı')
  if (/brand-mark__ring|nucleus/.test(brand)) failures.push('[brand-mark] yörünge halkaları kalkmalı')
}

// ── Task 5: sohbet ekranı tema token'larına bağlı ──────────────────────
{
  const chatFile = path.join(SRC, 'app', 'chat', 'page.tsx')
  const chat = [{ file: chatFile, text: fs.readFileSync(chatFile, 'utf8') }]
  forbid('chat/hex', chat, /#[0-9a-fA-F]{3,8}\b/)
  forbid('chat/white', chat, /\b(text|bg|border)-white\b|\bwhite\/\d+/)
  forbid('chat/glass', chat, /glass-card/)
  forbid('chat/model-label', chat, /m\.model\.split|font-mono/) // model adı balonda gösterilmez
  checks += 3
  if (!/import ['"]@\/components\/chat\.css['"]/.test(chat[0].text)) failures.push('[chat] @/components/chat.css import edilmeli')
  if (!/className="chat-disclaimer"/.test(chat[0].text)) failures.push('[chat] kısa uyarı .chat-disclaimer ile gösterilmeli')
  if (!/chat-info/.test(chat[0].text)) failures.push('[chat] bilgi (i) paneli olmalı: tam uyarı + model adı orada')
  const chatCssPath = path.join(SRC, 'components', 'chat.css')
  checks++
  if (!fs.existsSync(chatCssPath)) failures.push('[chat] src/components/chat.css yok')
  else {
    const chatCss = [{ file: chatCssPath, text: stripCssComments(fs.readFileSync(chatCssPath, 'utf8')) }]
    forbid('chat-css/hex', chatCss, /#[0-9a-fA-F]{3,8}\b/)
    forbid('chat-css/opacity', chatCss, /opacity\s*:\s*0?\.\d/)
  }
}

// ── Task 6: 12px taban, yazı ölçeği, yarıçap ölçeği ───────────────────
// Ölçek: caption 12 · small 14 · body 16 · title 17 · h2 20 · h1 24 · display 30 (· 36 masaüstü display)
const FONT_PX = new Set([12, 14, 16, 17, 20, 24, 30, 36])
const RADIUS_OK = new Set(['0', '6px', '10px', '14px', '999px', 'var(--r-md)', 'var(--r-lg)', 'inherit'])
{
  const declRe = (prop) => new RegExp(`(?:^|[;{\\s])${prop}\\s*:\\s*([^;}]+)`, 'gi')
  for (const { file, text } of cssFiles) {
    text.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(declRe('font-size'))) {
        checks++
        for (const px of m[1].matchAll(/(\d+(?:\.\d+)?)px/g)) {
          const n = Number(px[1])
          if (!FONT_PX.has(n)) failures.push(`[font-size ${n}px] ${rel(file)}:${i + 1}  ${line.trim().slice(0, 90)}`)
        }
        if (/\d(?:\.\d+)?(r?em)\b/.test(m[1])) failures.push(`[font-size em/rem] ${rel(file)}:${i + 1}  ${m[1].trim()}`)
      }
      for (const m of line.matchAll(declRe('border(?:-[a-z]+)*-radius'))) {
        checks++
        for (const part of m[1].trim().replace(/\s*!important/, '').split(/\s+(?![^(]*\))/)) {
          if (!RADIUS_OK.has(part)) failures.push(`[radius ${part}] ${rel(file)}:${i + 1}  ${line.trim().slice(0, 90)}`)
        }
      }
    })
  }
  // TSX'te keyfi piksel yazı boyutu da aynı ölçekte (text-[10px] / text-[11px] yasak)
  for (const { file, text } of tsxFiles) {
    text.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)) {
        checks++
        if (!FONT_PX.has(Number(m[1]))) failures.push(`[text-[${m[1]}px]] ${rel(file)}:${i + 1}  ${line.trim().slice(0, 90)}`)
      }
      for (const m of line.matchAll(/fontSize\s*(?::|=\{)\s*['"]?(\d+(?:\.\d+)?)/g)) {
        checks++
        if (!FONT_PX.has(Number(m[1]))) failures.push(`[fontSize ${m[1]}] ${rel(file)}:${i + 1}`)
      }
    })
  }
  // Global yarıçap token'ları da ölçeğe uyar
  const globals = fs.readFileSync(path.join(SRC, 'app', 'globals.css'), 'utf8')
  checks += 2
  if (!/--r-lg\s*:\s*14px/.test(globals)) failures.push('[radius token] --r-lg 14px olmalı')
  if (!/--r-md\s*:\s*10px/.test(globals)) failures.push('[radius token] --r-md 10px olmalı')
}

// ── Task 7: hitap her yerde "sen" (arayüz metinleri) ───────────────────
// "siz" zamiri, -ınız/-iniz iyelik ekleri ve resmî emir kipleri (seçin, danışın…) yasak.
// JSX'teki size={…} özelliği hariç.
{
  const L = '\\p{L}'
  const word = alt => `(?<!${L})(?:${alt})(?!${L})`
  const voice = new RegExp([
    word('siz|sizin|sizi|sizde|sizden'),
    `${word('size')}(?!\\s*[?=}:,])(?<![.{]size)`,
    `${L}(?:ınız|iniz|unuz|ünüz)${L}{0,3}(?!${L})`,
    word('seçin|ekleyin|yazın|girin|danışın|uyun|değiştirmeyin|dayandırmayın|bakın|edin|alın'),
    `(?:yabilirsiniz|ebilirsiniz|irsiniz|ırsınız|ursunuz|ürsünüz|sanız|seniz)(?!${L})`,
  ].join('|'), 'iu')
  const visible = tsxFiles.map(({ file, text }) => ({
    file,
    // yorum satırları kullanıcıya görünmez
    text: text.split('\n').map(line => (/^\s*(\/\/|\*|\/\*)/.test(line) ? '' : line)).join('\n'),
  }))
  forbid('hitap/siz', visible, voice)
}

// Bilgi mimarisi: tekrar eden saat etiketi ve gereksiz geri link yok, gruplar Sabah→Gece
{
  const dash = fs.readFileSync(path.join(SRC, 'app', 'dashboard', 'page.tsx'), 'utf8')
  const labs = fs.readFileSync(path.join(SRC, 'components', 'labs-panel.tsx'), 'utf8') // Tahlillerim sayfasının gövdesi
  const supp = fs.readFileSync(path.join(SRC, 'app', 'supplements', 'page.tsx'), 'utf8')
  checks += 4
  if (/className="dv-time"/.test(dash)) failures.push('[ia] dashboard satırında tekrar eden zaman etiketi (dv-time) kalkmalı')
  if (/labs-back|>Günlüğüm</.test(labs)) failures.push('[ia] Tahlillerim sayfasında "← Günlüğüm" geri linki kalkmalı')
  if (!/TIMES\.indexOf|TIME_ORDER|orderTimeGroups/.test(supp)) failures.push('[ia] takviye grupları Sabah→Öğle→Akşam→Gece sırasıyla gösterilmeli')
  if (/text-\[11px\]|text-\[10px\]/.test(dash + labs + supp)) failures.push('[ia] 12px altı yazı')
}

// ── Task 9: sabit renk yok, kart dili sade ──────────────────────────────
// Renkler yalnız src/app/globals.css'teki token'lardan gelir. Kapsam:
//   CSS: src/**/*.css (globals.css hariç)
//   TS/TSX: src/**/*.{ts,tsx} — src/lib hariç (lib/report/build-svg.ts PDF'e basılan SVG
//   üretir; orada CSS değişkeni çözülmez, renkler oradaki PRINT paletinde belgelenir).
// dangerouslySetInnerHTML istisnası yok: tek kullanım layout.tsx erken tema betiği, renk içermez.
{
  const HEX = /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/
  const RGB = /\brgba?\(/i
  const GLOBALS = path.join(SRC, 'app', 'globals.css')
  const LIB = path.join(SRC, 'lib') + path.sep
  const compCss = cssFiles.filter(f => f.file !== GLOBALS)
  const code = walk(SRC, ['.tsx', '.ts'])
    .filter(file => !file.startsWith(LIB) && !file.endsWith('.d.ts'))
    .map(file => ({ file, text: fs.readFileSync(file, 'utf8') }))
  forbid('color/css-hex', compCss, HEX)
  forbid('color/css-rgb', compCss, RGB)
  forbid('color/tsx-hex', code, HEX)
  forbid('color/tsx-rgb', code, RGB)
  // Tailwind'in sabit beyaz/siyahı da tema dışı (açık temada görünmez olur)
  forbid('color/tsx-white-black', code, /\b(?:text|bg|border|ring|placeholder|divide|fill|stroke|accent|outline|from|via|to)-(?:white|black)\b/)
  forbid('color/tsx-tw-palette', code, /\b(?:text|bg|border|ring|placeholder|accent|from|via|to|fill|stroke|outline|divide)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/)
  forbid('color/tsx-tw-shadow', code, /(?<![-\w])shadow-(?:sm|md|lg|xl|2xl|inner)\b/)

  // Gölge süs değildir: yalnız odak halkası (0 0 0 Npx), none, ya da --shadow-pop / --shadow-sheet
  forbid('card/box-shadow', compCss, /box-shadow\s*:(?!\s*(?:none\b|var\(--shadow-(?:pop|sheet)\)|(?:inset\s+)?0\s+0\s+0\s))/i)
  forbid('card/tsx-box-shadow', code, /boxShadow\s*:(?!\s*['"]var\(--shadow-(?:pop|sheet)\)['"])/)

  // IBM Plex yalnız 400/500/600 yüklenir; 700+ sahte kalın üretir
  forbid('font/weight', cssFiles, /font-weight\s*:\s*(?:[7-9]00|650|bold|bolder)\b/i)
  forbid('font/tw-weight', code, /\bfont-(?:bold|extrabold|black)\b|fontWeight\s*:\s*['"]?[7-9]00/)
  forbid('font/legacy', [...cssFiles, ...code], /Fraunces|DM Sans|var\(--serif/)

  // Kart ve input dili (globals.css)
  const g = stripCssComments(fs.readFileSync(GLOBALS, 'utf8'))
  checks += 3
  const card = g.match(/\.glass-card,\.glass-strong\s*\{([^}]*)\}/)
  if (!card || !/background:var\(--surface\)/.test(card[1]) || !/border:1px solid var\(--line\)/.test(card[1]) ||
      !/border-radius:14px/.test(card[1]) || !/box-shadow:none/.test(card[1])) failures.push('[card] .glass-card/.glass-strong = surface + 1px line + 14px + gölgesiz olmalı')
  const input = g.match(/\.dose-input\s*\{([^}]*)\}/)
  if (!input || !/background:var\(--input-bg\)/.test(input[1]) || !/border:1px solid var\(--input-border\)/.test(input[1]) ||
      !/border-radius:10px/.test(input[1])) failures.push('[input] .dose-input = input-bg + 1px input-border + 10px olmalı')
  if (!/@theme\s*\{[^}]*--radius-xl:\s*14px/.test(g)) failures.push('[radius] @theme ile Tailwind --radius-* 6/10/14 ölçeğine indirilmeli')

  // dashboard-v3.css: "daha insani arayüz" override bloğu ve koyu tema kalıntısı yok
  const dv = fs.readFileSync(path.join(SRC, 'components', 'dashboard-v3.css'), 'utf8')
  checks++
  if (/insani|!important/i.test(dv)) failures.push('[dashboard-v3] override bloğu (!important / "daha insani arayüz") temizlenmeli')
}

if (failures.length) {
  console.error(`Tasarım lint ihlali (${failures.length}):\n` + failures.join('\n'))
}
assert.equal(failures.length, 0, 'tasarım lint kuralları ihlal ediliyor')
console.log(`design-lint: ${cssFiles.length} CSS + ${tsxFiles.length} TSX dosyası, ${checks} kontrol geçti`)
