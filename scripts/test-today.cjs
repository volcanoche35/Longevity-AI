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

// ── Bugün ekranı kaynağı: kaldırılan öğeler geri gelmesin ──────────────
const dash = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'dashboard', 'page.tsx'), 'utf8')
assert.ok(!/metric-strip|GÜNLÜK PANEL|dv-eyebrow|dv-meta|Profili düzenle/.test(dash), 'metrik şeridi / eyebrow / profil meta şeridi kalkmalı')
assert.ok(!/CustomizeButton/.test(dash), 'Özelleştir düğmesi kalkmalı')
assert.ok(/role="progressbar"/.test(dash) && /aria-valuenow/.test(dash), 'ilerleme çubuğu progressbar rolü + aria değerleri taşımalı')
assert.ok(/todaySummaryLine\(/.test(dash), 'özet satırı saf fonksiyondan gelmeli')
assert.ok(/<time\b/.test(dash), 'satırda mono saat <time> ile verilmeli')
assert.ok(/'Geri al'/.test(dash) && /'Aldım'/.test(dash), 'işaret düğmesinin etiketi "Aldım"/"Geri al"')
console.log('PASS: Bugün ekranı sadeleştirme sözleşmesi')
console.log('ALL PASS: today')
