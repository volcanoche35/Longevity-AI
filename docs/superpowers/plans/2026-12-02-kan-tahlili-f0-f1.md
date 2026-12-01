# Kan Tahlili F0+F1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native — Volkan: DeepSeek'e iş yok, Opus inline). Steps use checkbox syntax.

**Goal:** Kullanıcı tahlil değerlerini elle veya metin katmanlı PDF'ten (tarayıcıda) girip onaylar; değerler lab aralığına göre işaretlenir, takviyelerle kaynaklı kurallar eşleşir, trend gösterilir.

**Architecture:** `src/lib/labs/` altında saf modüller (catalog → interpret → rules; redact → parse-report) + depolama (`store.ts`, wellness.ts'deki yerel/Supabase çift dal kalıbı). UI tek istemci bileşeni `labs-panel.tsx`, rota `/labs`. PDF `unpdf` dinamik importla tarayıcıda okunur.

**Tech Stack:** Next.js 16.4 App Router, TypeScript, Supabase JS 2, unpdf 2.2.x, Node native assert testleri.

**Spec:** `docs/superpowers/specs/2026-12-02-kan-tahlili-design.md`

## Global Constraints
- LLM/ağ çağrısı yok; tüm işaretleme ve kurallar deterministik.
- Uygulama hiçbir referans aralığı veya kritik eşik üretmez (D1, D2).
- Birim çevirme yok (D3). PDF/ham metin hiçbir yere yazılmaz (D6, KVKK).
- Metinler nötr: tanı/tedavi/doz yok, her not "hekiminize danışın" ile biter.
- Test kalıbı: `scripts/test-labs-*.cjs`, `scripts/ts-harness.cjs` ile .ts yüklenir, `npm test` hepsini koşar.
- Yeni bağımlılık yalnız `unpdf`.

## Review Focus
1. Türkçe ondalık virgül ("18,4") ve binlik nokta ("1.250") → doğru sayı (Task 2).
2. "Doğum Tarihi 01.01.1980" satırı tahlil tarihi sanılmamalı (Task 4).
3. Ad/TC içeren PDF satırları çıktı JSON'unda hiç geçmemeli (Task 4).
4. "HDL" satırı "Kolesterol" ile karışmamalı; en uzun eş anlamlı kazanır (Task 1, 4).
5. Aynı belirteç farklı birimlerle → trend uyarısı, sahte çizgi yok (Task 5).

---

### Task 1: Katalog
**Files:** Create `src/lib/labs/catalog.ts`, Test `scripts/test-labs-catalog.cjs`
**Produces:** `type AnalyteCode`; `interface Analyte {code, loinc, nameTr, synonyms: string[], units: string[], families: string[]}`; `ANALYTES: Analyte[]` (25, LOINC loinc.org'da doğrulanmış); `getAnalyte(code)`; `normalizeText(s)`; `findAnalyte(line): {analyte, end} | null` (en uzun eş anlamlı, token sınırı); `normalizeUnit(u): string`.
- [ ] Test: 25 kayıt, kodlar/LOINC tekil ve `^\d+-\d$`; `findAnalyte('HDL Kolesterol 52')` → hdl; `'D Vitamini (25-OH) 18,4'` → vitd; `'Hemoglobin A1c'` → hba1c (hgb değil); `'Serum Demiri'` → iron; `'Demir Bağlama Kapasitesi'` → tibc; tanınmayan → null; `normalizeUnit('µg/dL')===normalizeUnit('ug/dl')`.
- [ ] Kırmızıyı gör → uygula → yeşil → commit.

### Task 2: İşaretleme
**Files:** `src/lib/labs/interpret.ts`, `scripts/test-labs-interpret.cjs`
**Produces:** `type Interpretation = 'L'|'N'|'H'|'LL'|'HH'|'unknown'`; `parseNumber(s): number|null`; `parseValue(s): {value, comparator: '<'|'>'|null}|null`; `parseRange(s): {low: number|null, high: number|null, text: string}|null`; `parseLabFlag(s): 'L'|'H'|'LL'|'HH'|null`; `interpret({value, comparator, low, high, labFlag}): Interpretation`; `INTERPRETATION_LABEL`.
- [ ] Test: spec Bölüm 4'teki her dal; "18,4"→18.4, "1.250"→1250, "0.5"→0.5; "30-100", "30 - 100", "< 200", ">40", "0,4 – 4,8"; bayraklar H/L/HH/LL/Yüksek/Düşük/↑/↓/*kritik*; sınır dahil N.
- [ ] Kırmızı → uygula → yeşil → commit.

### Task 3: Kurallar
**Files:** `src/lib/labs/rules.ts`, `scripts/test-labs-rules.cjs`
**Consumes:** `recognizeFamilies` (interaction-review), `Interpretation`.
**Produces:** `LAB_SOURCES`; `LAB_RULES` (10); `URGENT_MESSAGE`; `interface LabNote {ruleId, analyteCode, kind: 'rule'|'urgent', text, sources}`; `evaluateLabRules(results: {analyteCode, interpretation}[], supplements: {name}[]): LabNote[]`.
- [ ] Test: D3+vitd L → 1 not; D3 yok → 0; vitd N → 0; biotin + tsh (N) → not; omega-3 + tg H; ca H ve L ikisi de; LL değer takviyesiz bile urgent; her notun ≥1 https kaynağı; metinlerde `/eksikliğiniz var|başlatın|mg alın/` yok, hepsi "hekim" içerir.
- [ ] Kırmızı → uygula → yeşil → commit.

### Task 4: Kimlik silme + ayrıştırıcı (+ PDF uçtan uca)
**Files:** `src/lib/labs/redact.ts`, `src/lib/labs/parse-report.ts`, `src/lib/labs/pdf-text.ts`, `scripts/test-labs-parse.cjs`
**Produces:** `redactIdentifiers(text): {text, removedLines: number}`; `interface DraftRow {analyteCode, valueText, unit, rangeText, labFlag, sourceLine}`; `parseReportText(text): {takenOn: string|null, rows: DraftRow[]}`; `extractPdfText(data: ArrayBuffer): Promise<{text, pages}>`.
- [ ] Test: örnek TR rapor metni (Ad Soyad, T.C. Kimlik No 11 hane, Protokol, Doğum Tarihi, Numune Tarihi, 8 belirteç satırı) → 8 satır, tarih = numune tarihi ISO, `JSON.stringify(sonuç)` adı/TC/protokolü içermez; aynı belirteç iki kez → ilki; elle üretilmiş minik PDF baytları → `extractPdfText` (Node'da unpdf) → `parseReportText` satır bulur.
- [ ] `npm i unpdf` → kırmızı → uygula → yeşil → commit.

### Task 5: Depolama + trend
**Files:** `src/lib/labs/store.ts`, `scripts/test-labs-store.cjs`
**Produces:** `LAB_CONSENT_VERSION = 'lab-1.0'`; `interface LabResult {analyteCode, loinc, value, comparator, unit, refLow, refHigh, refText, labFlag, interpretation}`; `interface LabReport {id, takenOn, source, consentVersion, createdAt, results}`; `validateReportInput(input, now): {ok, report?, errors}`; `buildSeries(reports, code): {points, mixedUnits}`; `loadLabReportsAsync()`, `saveLabReportAsync(input)`, `deleteLabReportAsync(id)`, `clearLabsAsync()` (yerel: `biotrack.labs.v1`; uzak: Supabase).
- [ ] Test: gelecek tarih reddi, boş sonuç reddi, rıza yoksa red, interpretation sunucu tarafında yeniden hesaplanır (istemcinin yolladığı yok sayılır), yerel kaydet/sil/temizle (ts-harness tarayıcısı), bozuk JSON çökmez, seri tarih sıralı + birim karışınca `mixedUnits`.
- [ ] Kırmızı → uygula → yeşil → commit.

### Task 6: SQL + hesap silme + dışa aktarma + aydınlatma
**Files:** Create `supabase-labs.sql`; Modify `src/app/api/account/delete/route.ts` (userTables'a `lab_results`, `lab_reports` başa), `src/lib/export-data.ts` (labs alanı), `src/lib/kvkk.ts` (LAB_CONSENT_LABEL + "2. İşlenen Veriler"e tahlil maddesi).
- [ ] SQL: spec Bölüm 6; idempotent; 8 politika.
- [ ] `npm test` yeşil → commit.

### Task 7: Arayüz
**Files:** `src/components/labs-panel.tsx`, `src/components/labs.css`, `src/app/labs/page.tsx`; Modify `src/app/tracking/page.tsx` (Tahlillerim bağlantısı), `src/components/settings-panel.tsx` (InfoLink).
- Akış: rapor listesi + notlar + trend → "Tahlil ekle" → tarih + (PDF seç | elle satır ekle) → onay formu (belirteç, değer, birim, aralık, lab işareti; canlı interpretation rozeti; maskeli kaynak satırı) → rıza kutusu → kaydet.
- [ ] `npm run lint` + `npm run build` temiz → commit.

### Task 8: Doğrulama
- [ ] `npm test`, `npm run lint`, `npm run build`; yerel `next start` + tarayıcıda /labs: elle giriş, PDF içe aktarma, silme.
