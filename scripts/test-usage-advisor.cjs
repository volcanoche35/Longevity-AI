/**
 * AI Kullanım Danışmanı testleri (Faz 5 / Bölüm 3):
 *  - usage-recommendations kayıtlarında slot + times (mevcut alanlar korunur)
 *  - usage-advisor saf katmanı: kural eşleme, parse sanitizasyonu, merge, önbellek anahtarı, tazelik
 *  - usage-advisor-client (demo modu, sahte fetch): önbellek, yedek kurallar, applyAdvice
 *  - /api/ai/advice rota statik kontrolleri
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

process.env.NEXT_PUBLIC_DEMO_MODE = 'true'
delete process.env.NEXT_PUBLIC_SUPABASE_URL
delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

const { installBrowser, makeStorage, freshRequire, stubSupabase, libPath } = require('./ts-harness.cjs')
stubSupabase()

const ROOT = path.join(__dirname, '..')
const results = []
const test = async (name, fn) => {
  try { await fn(); results.push(`PASS: ${name}`) }
  catch (err) { results.push(`FAIL: ${name}\n   ${err.stack || err.message}`); process.exitCode = 1 }
}

const profile = (o = {}) => ({
  age: '38', sex: 'male', heightCm: '182', weightKg: '82', goal: ['Daha iyi uyku'],
  medications: '', conditions: '', allergies: '', ...o,
})

async function main() {
  const recs = require(libPath('usage-recommendations.ts'))
  const adv = require(libPath('usage-advisor.ts'))
  const { isValidTime } = require(libPath('schedule.ts'))

  // ── 3.1 kayıtlar ───────────────────────────────────────────────
  await test('her öneri kaydında slot + geçerli times var; eski alanlar korunuyor', () => {
    assert.ok(recs.RECOMMENDATIONS.length >= 14)
    for (const r of recs.RECOMMENDATIONS) {
      for (const k of ['match', 'label', 'timing', 'food', 'synergy', 'caution', 'source']) assert.ok(k in r, `${r.label}: ${k} eksik`)
      assert.ok(adv.ADVICE_SLOTS.includes(r.slot), `${r.label}: slot`)
      assert.ok(Array.isArray(r.times) && r.times.length >= 1 && r.times.length <= 4 && r.times.every(isValidTime), `${r.label}: times`)
    }
  })

  await test('plan saatleri: D3 Sabah 08:00, Omega-3 Öğle 12:30, Magnezyum Akşam 21:30, Demir 07:30, Kalsiyum 19:30, Melatonin Gece 22:00, Probiyotik 07:45', () => {
    const at = n => { const r = recs.recommendationFor(n); return r && `${r.slot} ${r.times.join(',')}` }
    assert.equal(at('D3 Vitamini'), 'Sabah 08:00')
    assert.equal(at('K2 MK-7'), 'Sabah 08:00')
    assert.equal(at('Omega 3 Balık Yağı'), 'Öğle 12:30')
    assert.equal(at('Magnezyum Glisinat'), 'Akşam 21:30')
    assert.equal(at('Demir bisglisinat'), 'Sabah 07:30')
    assert.equal(at('B12'), 'Sabah 08:00')
    assert.equal(at('C vitamini'), 'Sabah 08:00')
    assert.equal(at('Çinko'), 'Sabah 08:00')
    assert.equal(at('Kalsiyum'), 'Akşam 19:30')
    assert.equal(at('CoQ10'), 'Sabah 08:00')
    assert.ok(at('Kreatin').endsWith('08:00'))
    assert.equal(at('Melatonin'), 'Gece 22:00')
    assert.equal(at('Probiyotik'), 'Sabah 07:45')
    assert.equal(at('Folik asit'), 'Sabah 08:00')
  })

  // ── ruleAdviceItem ────────────────────────────────────────────
  await test('ruleAdviceItem: D3→Sabah (yağlı öğün), Magnezyum→Akşam, Melatonin→Gece, bilinmeyen→null', () => {
    const d3 = adv.ruleAdviceItem({ id: 'a', name: 'D3 Vitamini 1000 IU' })
    assert.equal(d3.slot, 'Sabah'); assert.deepEqual(d3.times, ['08:00']); assert.equal(d3.source, 'rules')
    assert.match(d3.food, /[Yy]ağlı/)
    assert.equal(d3.id, 'a')
    assert.equal(adv.ruleAdviceItem({ id: 'b', name: 'Magnezyum Sitrat' }).slot, 'Akşam')
    assert.match(adv.ruleAdviceItem({ id: 'b', name: 'Magnezyum Sitrat' }).why, /uyku/)
    assert.equal(adv.ruleAdviceItem({ id: 'c', name: 'Melatonin' }).slot, 'Gece')
    assert.equal(adv.ruleAdviceItem({ id: 'd', name: 'Bilinmeyen Karışım X' }), null)
    assert.equal(adv.ruleAdviceItem({ id: 'e', name: '' }), null)
  })

  await test('ruleAdviceItem: demir için kahve/çay ayrımı spacing satırında; limitler uygulanıyor', () => {
    const fe = adv.ruleAdviceItem({ id: 'f', name: 'Demir' })
    assert.ok(fe.spacing.some(s => /kahve|çay/i.test(s)))
    assert.ok(fe.summary.length <= adv.ADVICE_LIMITS.summary)
    assert.ok(fe.cautions.length >= 1 && fe.cautions.length <= 3)
  })

  // ── parseAdviceResponse ───────────────────────────────────────
  const ids = ['1', '2', '3']
  await test('parse: bilinmeyen/tekrarlı id ve eksik summary/why atılıyor; source ai', () => {
    const out = adv.parseAdviceResponse({ items: [
      { id: '1', slot: 'Sabah', times: ['08:00'], summary: 'Kahvaltıda', why: 'Yağlı öğün emilime yardımcı olabilir', food: 'Yağlı öğün', spacing: [], cautions: [] },
      { id: '1', slot: 'Akşam', times: ['20:00'], summary: 'tekrar', why: 'tekrar' },
      { id: '99', slot: 'Sabah', times: ['08:00'], summary: 'yabancı', why: 'yabancı' },
      { id: '2', slot: 'Sabah', summary: '', why: 'x' },
      { id: '3', slot: 'Sabah', summary: 'x' },
      'çöp', null, ['dizi'],
    ] }, ids)
    assert.equal(out.length, 1)
    assert.equal(out[0].id, '1'); assert.equal(out[0].source, 'ai'); assert.equal(out[0].slot, 'Sabah')
  })

  await test('parse: geçersiz slot → Fark etmez; saatler doğrulanıp sıralanıyor, en çok 4', () => {
    const [it] = adv.parseAdviceResponse({ items: [{ id: '2', slot: 'Öğleden sonra', times: ['25:00', '7:00', '21:30', '08:00', '08:00', '12:00', '13:00', '14:00', 9], summary: 's', why: 'w' }] }, ids)
    assert.equal(it.slot, 'Fark etmez')
    assert.deepEqual(it.times, ['08:00', '12:00', '13:00', '14:00'])
    const [t2] = adv.parseAdviceResponse({ items: [{ id: '2', times: 'sabah', summary: 's', why: 'w' }] }, ids)
    assert.deepEqual(t2.times, [])
  })

  await test('parse: uzun metinler kırpılıyor, dizi limitleri, açılı ayraç/kontrol karakteri temizleniyor', () => {
    const long = 'a'.repeat(1000)
    const [it] = adv.parseAdviceResponse({ items: [{
      id: '3', slot: 'Gece', times: ['22:00'], summary: long, why: long, food: long,
      spacing: [long, 'b', 'c', 'd', 'e', 'f', 7, ''], cautions: ['x', 'y', 'z', 'w'],
    }] }, ids)
    assert.equal(it.summary.length, adv.ADVICE_LIMITS.summary)
    assert.ok(it.summary.endsWith('…'))
    assert.equal(it.why.length, adv.ADVICE_LIMITS.why)
    assert.equal(it.food.length, adv.ADVICE_LIMITS.food)
    assert.equal(it.spacing.length, 4); assert.ok(it.spacing[0].length <= 120)
    assert.equal(it.cautions.length, 3)
    const [clean] = adv.parseAdviceResponse({ items: [{ id: '1', summary: '<script>al</script>\u0000 sabah', why: 'ok' }] }, ids)
    assert.ok(!/[<>\u0000]/.test(clean.summary))
  })

  await test('parse: kod bloklu metin, doğrudan dizi ve bozuk girdi', () => {
    const text = 'İşte:\n```json\n{"items":[{"id":"1","slot":"Sabah","times":["08:00"],"summary":"s","why":"w"}]}\n```'
    assert.equal(adv.parseAdviceResponse(text, ids).length, 1)
    assert.equal(adv.parseAdviceResponse([{ id: 2, summary: 's', why: 'w' }], ids)[0].id, '2')
    assert.deepEqual(adv.parseAdviceResponse('çöp {bozuk', ids), [])
    assert.deepEqual(adv.parseAdviceResponse(null, ids), [])
    assert.deepEqual(adv.parseAdviceResponse({ items: 'x' }, ids), [])
    assert.equal(adv.extractJsonObject('yok'), null)
  })

  // ── mergeAdvice ───────────────────────────────────────────────
  await test('merge: AI öğesi öncelikli, yoksa kural, ikisi de yoksa atlanır; sıra takviye sırası', () => {
    const supps = [{ id: '1', name: 'D3' }, { id: '2', name: 'Magnezyum' }, { id: '3', name: 'Gizemli Toz' }]
    const ai = adv.parseAdviceResponse({ items: [{ id: '2', slot: 'Akşam', times: ['21:00'], summary: 'AI', why: 'w' }] }, ids)
    const out = adv.mergeAdvice(ai, supps)
    assert.deepEqual(out.map(i => [i.id, i.source]), [['1', 'rules'], ['2', 'ai']])
    const map = adv.adviceForSupplementsMap(out)
    assert.equal(map['2'].summary, 'AI'); assert.equal(map['3'], undefined)
  })

  await test('isAdviceApplied: dilim + saat aynıysa true; Fark etmez yalnız saate bakar', () => {
    assert.equal(adv.isAdviceApplied({ slot: 'Sabah', times: ['08:00'] }, { id: '1', name: 'x', time_of_day: 'Sabah', schedule: ['08:00'] }), true)
    assert.equal(adv.isAdviceApplied({ slot: 'Akşam', times: ['08:00'] }, { id: '1', name: 'x', time_of_day: 'Sabah', schedule: ['08:00'] }), false)
    assert.equal(adv.isAdviceApplied({ slot: 'Sabah', times: ['08:00'] }, { id: '1', name: 'x', time_of_day: 'Sabah', schedule: [] }), false)
    assert.equal(adv.isAdviceApplied({ slot: 'Fark etmez', times: ['08:00'] }, { id: '1', name: 'x', time_of_day: 'Gece', schedule: ['08:00'] }), true)
    assert.equal(adv.formatAdviceWhen({ slot: 'Sabah', times: ['08:00'] }), 'Sabah · 08:00')
  })

  // ── önbellek anahtarı + tazelik ──────────────────────────────
  await test('adviceCacheKey: kararlı; profil/ad/doz değişince değişir; saat/dilim değişince değişmez', () => {
    const list = [{ id: '1', name: 'D3', dosage: '1000 IU', time_of_day: 'Sabah', schedule: ['08:00'] }, { id: '2', name: 'Mg' }]
    const k = adv.adviceCacheKey(profile(), list)
    assert.match(k, /^v1:[0-9a-f]{8}$/)
    assert.equal(adv.adviceCacheKey(profile(), [...list].reverse()), k)
    assert.notEqual(adv.adviceCacheKey(profile({ weightKg: '83' }), list), k)
    assert.notEqual(adv.adviceCacheKey(null, list), k)
    assert.notEqual(adv.adviceCacheKey(profile(), [{ ...list[0], dosage: '2000 IU' }, list[1]]), k)
    assert.notEqual(adv.adviceCacheKey(profile(), list.slice(0, 1)), k)
    assert.equal(adv.adviceCacheKey(profile(), [{ ...list[0], time_of_day: 'Akşam', schedule: ['20:00'] }, list[1]]), k)
  })

  await test('isAdviceFresh: 24 saat TTL, bozuk/gelecek tarih bayat', () => {
    const now = Date.parse('2026-12-16T12:00:00Z')
    assert.equal(adv.ADVICE_TTL_MS, 86400000)
    assert.equal(adv.isAdviceFresh(new Date(now - 3600e3).toISOString(), now), true)
    assert.equal(adv.isAdviceFresh(now - adv.ADVICE_TTL_MS + 1, now), true)
    assert.equal(adv.isAdviceFresh(now - adv.ADVICE_TTL_MS, now), false)
    assert.equal(adv.isAdviceFresh('dün', now), false)
    assert.equal(adv.isAdviceFresh(undefined, now), false)
    assert.equal(adv.isAdviceFresh(now + 3600e3, now), false)
  })

  await test('readAdviceCache: anahtar eşleşmezse/bayatsa/bozuksa null; öğeler yeniden sanitize', () => {
    const now = Date.parse('2026-12-16T12:00:00Z')
    const rec = { key: 'v1:abc', generatedAt: new Date(now - 1000).toISOString(), items: [{ id: '1', slot: 'X', times: ['08:00'], summary: 's', why: 'w', source: 'rules' }, { id: '9', summary: 's', why: 'w' }] }
    const got = adv.readAdviceCache(JSON.stringify(rec), 'v1:abc', ids, now)
    assert.equal(got.length, 1); assert.equal(got[0].slot, 'Fark etmez'); assert.equal(got[0].source, 'ai')
    assert.equal(adv.readAdviceCache(JSON.stringify(rec), 'v1:zzz', ids, now), null)
    assert.equal(adv.readAdviceCache(JSON.stringify({ ...rec, generatedAt: '2026-12-14T00:00:00Z' }), 'v1:abc', ids, now), null)
    assert.equal(adv.readAdviceCache('{bozuk', 'v1:abc', ids, now), null)
    assert.equal(adv.readAdviceCache(null, 'v1:abc', ids, now), null)
  })

  await test('profileChips: yaş · boy · kilo · cinsiyet; null → []', () => {
    assert.deepEqual(adv.profileChips(profile()), ['38 yaş', '182 cm', '82 kg', 'Erkek'])
    assert.deepEqual(adv.profileChips(profile({ heightCm: '', sex: null })), ['38 yaş', '82 kg'])
    assert.deepEqual(adv.profileChips(null), [])
  })

  await test('usage-advisor saf ve SSR uyumlu (DOM/localStorage/fetch yok, use client yok)', () => {
    const src = fs.readFileSync(libPath('usage-advisor.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    assert.ok(!/\b(window|document|localStorage|fetch)\b/.test(src))
    assert.ok(!/use client/.test(src))
  })

  // ── 3.3 istemci (demo modu, sahte fetch) ─────────────────────
  const storage = makeStorage({
    initial: {
      'biotrack.demo.supplements.v1': JSON.stringify([
        { id: 's1', name: 'D3 Vitamini', dosage: '1000 IU', frequency: 'Günlük', time_of_day: 'Akşam', notes: '', schedule: [] },
        { id: 's2', name: 'Magnezyum Glisinat', dosage: '200 mg', frequency: 'Günlük', time_of_day: 'Sabah', notes: '', schedule: ['09:00'] },
        { id: 's3', name: 'Gizemli Toz', dosage: '', frequency: '', time_of_day: '', notes: '', schedule: [] },
      ]),
      'biotrack.profile.v1': JSON.stringify({ displayName: 'Test', age: '38', sex: 'male', heightCm: '182', weightKg: '82', aiProfileConsent: true, onboardingComplete: true }),
    },
  })
  installBrowser({ storage })
  const calls = []
  let respond = () => ({ ok: true, status: 200, json: async () => ({ ok: true, generatedAt: new Date().toISOString(), items: [
    { id: 's1', slot: 'Sabah', times: ['08:30'], summary: 'Kahvaltıda yağlı öğünle', why: '38 yaş, 82 kg profiline göre genel bilgi', food: 'Yağlı öğün', spacing: [], cautions: [] },
    { id: 'yabanci', slot: 'Sabah', times: ['08:00'], summary: 'x', why: 'y' },
  ] }) })
  global.fetch = async (url, init) => { calls.push({ url, init }); return respond() }
  const client = freshRequire(libPath('usage-advisor-client.ts'))
  const data = require(libPath('data.ts'))

  await test('client cacheOnly: önbellek boş → ağa çıkmadan kural tabanlı (fallback)', async () => {
    const r = await client.getUsageAdvice({ cacheOnly: true })
    assert.equal(calls.length, 0)
    assert.equal(r.fallback, true); assert.equal(r.profileUsed, true)
    assert.deepEqual(r.items.map(i => [i.id, i.source]), [['s1', 'rules'], ['s2', 'rules']])
  })

  await test('client: AI isteği profil + listeyle gider; sonuç sanitize + merge + önbelleğe yazılır', async () => {
    const r = await client.getUsageAdvice()
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/ai/advice')
    const body = JSON.parse(calls[0].init.body)
    assert.equal(body.profile.age, '38'); assert.equal(body.profile.displayName, undefined)
    assert.deepEqual(body.supplements.map(s => s.id), ['s1', 's2', 's3'])
    assert.equal(r.fallback, false); assert.equal(r.cached, false)
    assert.deepEqual(r.items.map(i => [i.id, i.source]), [['s1', 'ai'], ['s2', 'rules']])
    const saved = JSON.parse(storage.getItem('biotrack.usage.advice.v1'))
    assert.match(saved.key, /^v1:/); assert.equal(saved.items.length, 1)
  })

  await test('client: taze önbellek → ağa çıkmaz (cached); refresh → yeniden ister', async () => {
    const r = await client.getUsageAdvice()
    assert.equal(calls.length, 1); assert.equal(r.cached, true); assert.equal(r.items[0].source, 'ai')
    await client.getUsageAdvice({ refresh: true })
    assert.equal(calls.length, 2)
  })

  await test('client: API hatası / çevrimdışı → kural tabanlı + hata metni', async () => {
    respond = () => ({ ok: false, status: 502, json: async () => ({ ok: false, error: 'AI şu an cevap veremiyor' }) })
    const r = await client.getUsageAdvice({ refresh: true })
    assert.equal(r.fallback, true); assert.equal(r.error, 'AI şu an cevap veremiyor')
    assert.ok(r.items.every(i => i.source === 'rules'))
    global.fetch = async () => { throw new TypeError('Failed to fetch') }
    const off = await client.getUsageAdvice({ refresh: true })
    assert.equal(off.fallback, true); assert.ok(off.items.length === 2)
  })

  await test('client: AI izni yoksa profil gönderilmez (null), profileUsed false', async () => {
    storage.setItem('biotrack.profile.v1', JSON.stringify({ displayName: 'Test', age: '38', aiProfileConsent: false, onboardingComplete: true }))
    let sent
    global.fetch = async (url, init) => { sent = JSON.parse(init.body); return { ok: false, status: 500, json: async () => ({ ok: false }) } }
    const r = await client.getUsageAdvice({ refresh: true })
    assert.equal(sent.profile, null); assert.equal(r.profileUsed, false)
  })

  await test('applyAdvice: time_of_day + schedule yazılır; Fark etmez mevcut dilimi korur', async () => {
    assert.equal(await client.applyAdvice('s1', { slot: 'Sabah', times: ['08:30'] }), true)
    let row = (await data.listSupplements()).find(s => s.id === 's1')
    assert.equal(row.time_of_day, 'Sabah'); assert.deepEqual(row.schedule, ['08:30'])
    assert.equal(await client.applyAdvice('s2', { slot: 'Fark etmez', times: ['21:30'] }), true)
    row = (await data.listSupplements()).find(s => s.id === 's2')
    assert.equal(row.time_of_day, 'Sabah'); assert.deepEqual(row.schedule, ['21:30'])
    assert.equal(await client.applyAdvice('yok', { slot: 'Sabah', times: ['08:00'] }), false)
  })

  // ── 3.2 rota statik kontrolleri ──────────────────────────────
  await test('rota /api/ai/advice: yapılandırma, oturum, hız sınırı, profil, sanitizasyon, 502', () => {
    const file = path.join(ROOT, 'src', 'app', 'api', 'ai', 'advice', 'route.ts')
    assert.ok(fs.existsSync(file), 'rota dosyası yok')
    const src = fs.readFileSync(file, 'utf8')
    assert.match(src, /export async function POST/)
    assert.match(src, /isAIConfigured\(\)/)
    assert.match(src, /isDemoMode\(\)[\s\S]*supabase\.auth\.getUser\(token\)/)
    assert.match(src, /rateLimited\(ip\)/)
    assert.match(src, /const LIMIT = 10\b/)
    assert.match(src, /parseHealthProfile\(raw\.profile\)/)
    assert.match(src, /buildHealthContext\(/)
    assert.match(src, /buildKnowledgeContext\(/)
    assert.match(src, /askAI\(/)
    assert.match(src, /import \{[^}]*parseAdviceResponse[^}]*\} from '@\/lib\/usage-advisor'/)
    assert.match(src, /extractJsonObject\(reply\.content\)/)
    assert.match(src, /502/)
    assert.match(src, /MAX_SUPPLEMENTS = 40/)
    assert.match(src, /KİŞİSEL DOZ ÖNERME/)
    assert.match(src, /kahve\/çaydan 1–2 saat ayrı/)
    assert.match(src, /Magnezyum[^\n]*akşam[^\n]*uykuya yardımcı olabilir/)
    assert.match(src, /kişiselleştirme iddiasında bulunma/)
  })

  await test('arayüz: takviyeler sayfası danışman kartı + öneri bloğu + aria-live', () => {
    const page = fs.readFileSync(path.join(ROOT, 'src', 'app', 'supplements', 'page.tsx'), 'utf8')
    assert.match(page, /getUsageAdvice/)
    assert.match(page, /applyAdvice/)
    assert.match(page, /Kullanım danışmanı/)
    assert.match(page, /Kullanım önerisi/)
    assert.match(page, /aria-live="polite"/)
    assert.match(page, /aria-busy/)
    assert.match(page, /Sparkles/)
    assert.match(page, /href="\/profile"/)
  })

  await test('hero halkası aura üstünde okunur: --surface merkez disk + kontrast katmanı', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src', 'components', 'dashboard-v3.css'), 'utf8')
    assert.match(css, /\.dv-ring::after\s*\{[^}]*background:\s*var\(--surface\)/)
    assert.match(css, /\.dv-ring::before\s*\{[^}]*color-mix\(in srgb, var\(--surface\)/)
    assert.match(css, /\.dv-ring-num\s*\{[^}]*z-index:\s*2/)
  })

  for (const line of results) console.log(line)
  if (process.exitCode) console.log('FAILED: usage-advisor')
  else console.log('ALL PASS: usage-advisor')
}

main()
