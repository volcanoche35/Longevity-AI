/**
 * Bugün ekranı özeti: "2/4 alındı · sıradaki: 21:30" + ilerleme yüzdesi + tarih başlığı.
 * Çalıştırma: node scripts/test-today.cjs
 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { libPath } = require('./ts-harness.cjs')

const { summarizeToday, todaySummaryLine, rowTime, formatToday } = require(libPath('today.ts'))

const row = (id, schedule = []) => ({ id, schedule })
const at = (h, m) => h * 60 + m

// ── Sayım ──────────────────────────────────────────────────────────────
const rows = [row('a', ['08:00']), row('b', ['13:00']), row('c', ['21:30']), row('d')]
let s = summarizeToday(rows, ['a', 'b'], at(12, 0))
assert.deepEqual([s.taken, s.total, s.percent], [2, 4, 50])
// sıradaki: alınmamış satırlardan şimdiden sonraki en erken saat (b alındı → 21:30)
assert.equal(s.next, '21:30')
assert.equal(todaySummaryLine(s), '2/4 alındı · sıradaki: 21:30')
console.log('PASS: alınan/toplam ve sıradaki saat')

// Envanterde olmayan bayat işaret sayılmaz; tekrar eden id bir kez sayılır.
s = summarizeToday(rows, ['a', 'silinmis', 'a'], at(7, 0))
assert.deepEqual([s.taken, s.total], [1, 4])
assert.equal(s.next, '13:00')
console.log('PASS: bayat ve tekrarlı işaretler sayılmıyor')

// Tam o dakika "sıradaki" sayılır; sonraki yoksa "sıradaki yok".
assert.equal(summarizeToday(rows, [], at(21, 30)).next, '21:30')
s = summarizeToday(rows, [], at(22, 0))
assert.equal(s.next, null)
assert.equal(todaySummaryLine(s), '0/4 alındı · sıradaki yok')
// Her şey alındıysa sıradaki yok, %100
s = summarizeToday(rows, ['a', 'b', 'c', 'd'], at(6, 0))
assert.deepEqual([s.next, s.percent], [null, 100])
// Boş envanter: 0/0, %0, bölme hatası yok
s = summarizeToday([], [], at(9, 0))
assert.deepEqual([s.taken, s.total, s.percent, s.next], [0, 0, 0, null])
assert.equal(todaySummaryLine(s), '0/0 alındı · sıradaki yok')
// Bir satırın birden çok saati: geçmiş saat atlanır, geçersiz saat yok sayılır.
assert.equal(summarizeToday([row('x', ['08:00', '25:00', '20:00'])], [], at(9, 0)).next, '20:00')
// Yüzde tamsayıya yuvarlanır
assert.equal(summarizeToday([row('a'), row('b'), row('c')], ['a'], 0).percent, 33)
console.log('PASS: sınır durumları (son dakika, hepsi alındı, boş envanter, çoklu saat)')

// ── Satır saati ────────────────────────────────────────────────────────
assert.equal(rowTime(row('a', ['21:00', '08:00'])), '08:00')
assert.equal(rowTime(row('a', ['bozuk'])), null)
assert.equal(rowTime(row('a')), null)
console.log('PASS: satır saati = geçerli en erken planlı saat')

// ── Tarih başlığı: "Salı, 16 Aralık" ───────────────────────────────────
assert.equal(formatToday(new Date(2026, 11, 15, 12)), 'Salı, 15 Aralık')
assert.equal(formatToday(new Date(2026, 0, 4, 12)), 'Pazar, 4 Ocak')
console.log('PASS: tarih başlığı "Gün, G Ay"')

// ── Katlanabilir saat grupları: varsayılan KAPALI (sakin açılış) ───────
// Harita { grup: boolean }: false = kullanıcı açtı, true = kapalı. Kayıt yoksa kapalı.
const { readCollapsed, toggleCollapsed, isGroupCollapsed, isCollapsed, greeting, toneForHour, COLLAPSED_STORAGE_KEY } = require(libPath('today.ts'))
assert.equal(COLLAPSED_STORAGE_KEY, 'biotrack.today.collapsed.v1')
const GROUPS = ['Sabah', 'Öğle', 'Akşam', 'Gece', 'Diğer']
// Kayıt yok / bozuk / yabancı içerik → boş harita → hepsi kapalı
for (const junk of [null, undefined, '', '{', 'null', '[]', '"Sabah"', '42', 'true']) {
  const map = readCollapsed(junk)
  assert.deepEqual({ ...map }, {}, String(junk))
  for (const g of GROUPS) assert.equal(isGroupCollapsed(map, g), true, `${String(junk)} → ${g} kapalı`)
}
// {"Sabah":false} → yalnız Sabah açık
{
  const map = readCollapsed('{"Sabah":false}')
  assert.equal(isGroupCollapsed(map, 'Sabah'), false, 'Sabah açık')
  for (const g of GROUPS.slice(1)) assert.equal(isGroupCollapsed(map, g), true, `${g} kapalı`)
}
// Yalnız boolean değerli, boş olmayan anahtarlar kabul (eski v1 kaydı { X: true } uyumlu)
assert.deepEqual({ ...readCollapsed('{"Sabah":true,"Öğle":false,"Gece":1,"":false,"Akşam":"false"}') }, { Sabah: true, Öğle: false })
// toggle: kapalı → açık (false yazılır) → kapalı (true); girdi değişmez
const m0 = readCollapsed(null)
const m1 = toggleCollapsed(m0, 'Sabah')
assert.deepEqual({ ...m1 }, { Sabah: false }, 'açılan grup false olarak yazılır')
assert.equal(isGroupCollapsed(m1, 'Sabah'), false)
assert.deepEqual({ ...m0 }, {}, 'girdi haritası değişmemeli')
const m2 = toggleCollapsed(m1, 'Sabah')
assert.deepEqual({ ...m2 }, { Sabah: true })
assert.equal(isGroupCollapsed(m2, 'Sabah'), true)
const m3 = toggleCollapsed(toggleCollapsed(m0, 'Gece'), 'Öğle')
assert.deepEqual({ ...m3 }, { Gece: false, Öğle: false })
// JSON gidiş-dönüş (localStorage'a yazılan biçim)
assert.deepEqual({ ...readCollapsed(JSON.stringify(m3)) }, { Gece: false, Öğle: false })
assert.equal(isGroupCollapsed(readCollapsed(JSON.stringify(m3)), 'Sabah'), true)
// Geriye uyumlu takma ad
assert.equal(isCollapsed, isGroupCollapsed)
console.log('PASS: katlanabilir gruplar (varsayılan kapalı, {Sabah:false}, toggle, bozuk JSON, gidiş-dönüş)')

// ── Zaman tonu: 05–11 morning · 11–16 midday · 16–21 evening · kalan night ─
const tones = { 0: 'night', 4: 'night', 5: 'morning', 10: 'morning', 11: 'midday', 15: 'midday', 16: 'evening', 20: 'evening', 21: 'night', 23: 'night' }
for (const [h, tone] of Object.entries(tones)) assert.equal(toneForHour(Number(h)), tone, `saat ${h}`)
assert.equal(toneForHour(24), 'night', '24 → 0')
assert.equal(toneForHour(-1), 'night', '-1 → 23')
assert.equal(toneForHour(9.9), 'morning', 'kesirli saat aşağı yuvarlanır')
assert.equal(toneForHour(Number.NaN), 'midday', 'geçersiz saat → nötr gün ortası')
console.log('PASS: toneForHour saat → zaman tonu')

// ── Selam: saate göre ──────────────────────────────────────────────────
assert.equal(greeting(8, 'Volkan'), 'Günaydın, Volkan')
assert.equal(greeting(5, 'Volkan'), 'Günaydın, Volkan')
assert.equal(greeting(11, 'Volkan'), 'Günaydın, Volkan')
assert.equal(greeting(12, 'Volkan'), 'İyi günler, Volkan')
assert.equal(greeting(17, 'Volkan'), 'İyi günler, Volkan')
assert.equal(greeting(18, 'Volkan'), 'İyi akşamlar, Volkan')
assert.equal(greeting(2, 'Volkan'), 'İyi akşamlar, Volkan')
assert.equal(greeting(4, 'Volkan'), 'İyi akşamlar, Volkan')
assert.equal(greeting(9, '  Ayşe Nur Yılmaz '), 'Günaydın, Ayşe', 'yalnız ilk ad')
assert.equal(greeting(9, ''), 'Günaydın', 'ad yoksa yalnız selam')
assert.equal(greeting(20, null), 'İyi akşamlar')
console.log('PASS: selam saate göre (Günaydın / İyi günler / İyi akşamlar)')

// ── Bugün ekranı kaynağı: kaldırılan öğeler geri gelmesin ──────────────
const dash = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'dashboard', 'page.tsx'), 'utf8')
assert.ok(!/metric-strip|GÜNLÜK PANEL|dv-eyebrow|dv-meta|Profili düzenle/.test(dash), 'metrik şeridi / eyebrow / profil meta şeridi kalkmalı')
assert.ok(!/CustomizeButton/.test(dash), 'Özelleştir düğmesi kalkmalı')
assert.ok(/role="progressbar"/.test(dash) && /aria-valuenow/.test(dash), 'ilerleme çubuğu progressbar rolü + aria değerleri taşımalı')
// Saat grupları katlanabilir: başlık düğme, aria-expanded + aria-controls, durum saf fonksiyondan
assert.ok(/className="tl-toggle"/.test(dash), 'grup başlığı bir düğme (tl-toggle) olmalı')
assert.ok(/aria-expanded=\{/.test(dash) && /aria-controls=\{/.test(dash), 'grup düğmesi aria-expanded + aria-controls taşımalı')
assert.ok(/toggleCollapsed\(/.test(dash) && /readCollapsed\(/.test(dash) && /COLLAPSED_STORAGE_KEY/.test(dash), 'katlama durumu today.ts saf fonksiyonlarıyla, sabit anahtarla')
assert.ok(/ChevronDown/.test(dash), 'chevron (lucide ChevronDown) olmalı')
assert.ok(/isGroupCollapsed\(/.test(dash), 'açık/kapalı kararı isGroupCollapsed ile (varsayılan kapalı)')
assert.ok(/hidden=\{!open\}/.test(dash), 'kapalı grubun listesi hidden')
assert.ok(!/SSR'de ve ilk açılışta hepsi açık/.test(dash), 'eski "hepsi açık" varsayımı kalkmalı')
// Hero: zaman tonu + three.js aura yalnız istemcide
assert.ok(/toneForHour\(/.test(dash) && /data-tone=\{heroTone\}/.test(dash), 'hero data-tone toneForHour ile')
assert.ok(/todaySummaryLine\(/.test(dash), 'özet satırı saf fonksiyondan gelmeli')
assert.ok(/<time\b/.test(dash), 'satırda mono saat <time> ile verilmeli')
assert.ok(/'Geri al'/.test(dash) && /'Aldım'/.test(dash), 'işaret düğmesinin etiketi "Aldım"/"Geri al"')
console.log('PASS: Bugün ekranı sadeleştirme sözleşmesi')
console.log('ALL PASS: today')
