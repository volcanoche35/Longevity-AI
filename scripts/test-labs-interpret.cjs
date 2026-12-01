/**
 * src/lib/labs/interpret.ts sözleşme testleri (spec Bölüm 4).
 * Çalıştırma: node scripts/test-labs-interpret.cjs
 */
const assert = require('node:assert/strict')
const { libPath } = require('./ts-harness.cjs')

const { parseNumber, parseValue, parseRange, parseLabFlag, interpret, INTERPRETATION_LABEL } =
  require(libPath('labs/interpret.ts'))

let checks = 0
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++ }

// ── parseNumber: TR ondalık virgül, binlik nokta ───────────────────────
eq(parseNumber('18,4'), 18.4)
eq(parseNumber('18.4'), 18.4)
eq(parseNumber('0,5'), 0.5)
eq(parseNumber('0.5'), 0.5)
eq(parseNumber('1.250'), 1250)      // binlik nokta
eq(parseNumber('1.250,5'), 1250.5)
eq(parseNumber('1,250.5'), 1250.5)
eq(parseNumber('120'), 120)
eq(parseNumber(' 7 '), 7)
eq(parseNumber('abc'), null)
eq(parseNumber(''), null)
eq(parseNumber('1.2.3'), null)

// ── parseValue: karşılaştırıcı ──────────────────────────────────────────
eq(parseValue('<0,5'), { value: 0.5, comparator: '<' })
eq(parseValue('< 0.5'), { value: 0.5, comparator: '<' })
eq(parseValue('>90'), { value: 90, comparator: '>' })
eq(parseValue('≤3'), { value: 3, comparator: '<' })
eq(parseValue('18,4'), { value: 18.4, comparator: null })
eq(parseValue('yok'), null)

// ── parseRange ──────────────────────────────────────────────────────────
eq(parseRange('30-100'), { low: 30, high: 100, text: '30-100' })
eq(parseRange('30 - 100'), { low: 30, high: 100, text: '30 - 100' })
eq(parseRange('0,4 – 4,8'), { low: 0.4, high: 4.8, text: '0,4 – 4,8' })
eq(parseRange('< 200'), { low: null, high: 200, text: '< 200' })
eq(parseRange('>40'), { low: 40, high: null, text: '>40' })
eq(parseRange('(13.5-17.5)'), { low: 13.5, high: 17.5, text: '(13.5-17.5)' })
eq(parseRange(''), null)
eq(parseRange('bakınız'), null)
eq(parseRange('100-30'), null) // ters aralık reddedilir

// ── parseLabFlag ────────────────────────────────────────────────────────
eq(parseLabFlag('H'), 'H')
eq(parseLabFlag('L'), 'L')
eq(parseLabFlag('HH'), 'HH')
eq(parseLabFlag('LL'), 'LL')
eq(parseLabFlag('Yüksek'), 'H')
eq(parseLabFlag('Düşük'), 'L')
eq(parseLabFlag('↑'), 'H')
eq(parseLabFlag('↓'), 'L')
eq(parseLabFlag('*KRİTİK* yüksek'), 'HH')
eq(parseLabFlag('kritik düşük'), 'LL')
eq(parseLabFlag('panik H'), 'HH')
eq(parseLabFlag(''), null)
eq(parseLabFlag('N'), null)
eq(parseLabFlag('Normal'), null)

// ── interpret: öncelik lab işareti > aralık > unknown ──────────────────
const I = (o) => interpret({ value: null, comparator: null, low: null, high: null, labFlag: null, ...o })
eq(I({ value: 18.4, low: 30, high: 100 }), 'L')
eq(I({ value: 120, low: 30, high: 100 }), 'H')
eq(I({ value: 50, low: 30, high: 100 }), 'N')
eq(I({ value: 30, low: 30, high: 100 }), 'N')   // sınır dahil
eq(I({ value: 100, low: 30, high: 100 }), 'N')
eq(I({ value: 250, high: 200 }), 'H')
eq(I({ value: 150, high: 200 }), 'N')
eq(I({ value: 35, low: 40 }), 'L')
eq(I({ value: 50 }), 'unknown')                  // aralık yok → kendi aralığını üretmez
eq(I({ value: 50, labFlag: 'H' }), 'H')           // lab işareti kazanır
eq(I({ value: 50, low: 30, high: 100, labFlag: 'L' }), 'L')
eq(I({ value: 7, low: 3.5, high: 5.1, labFlag: 'HH' }), 'HH')
eq(I({ value: 7, low: 3.5, high: 5.1 }), 'H')     // uygulama HH üretmez
eq(I({ value: null, low: 1, high: 2 }), 'unknown')
// karşılaştırıcılar
eq(I({ value: 0.5, comparator: '<', high: 5 }), 'N')
eq(I({ value: 10, comparator: '<', low: 10, high: 50 }), 'L')
eq(I({ value: 20, comparator: '<', low: 10, high: 50 }), 'unknown')
eq(I({ value: 90, comparator: '>', low: 60 }), 'N')
eq(I({ value: 50, comparator: '>', low: 10, high: 50 }), 'H')
eq(I({ value: 20, comparator: '>', low: 10, high: 50 }), 'unknown')

eq(Object.keys(INTERPRETATION_LABEL).sort(), ['H', 'HH', 'L', 'LL', 'N', 'unknown'])
eq(INTERPRETATION_LABEL.unknown, 'Aralık bilinmiyor')

console.log(`labs-interpret: ${checks} kontrol geçti`)
