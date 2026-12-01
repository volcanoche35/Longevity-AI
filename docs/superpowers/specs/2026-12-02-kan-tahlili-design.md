# Kan Tahlili — Faz 0 + Faz 1 Tasarımı (sadeleştirilmiş)

> Tarih: 2026-12-02 · Durum: onaylandı (Volkan: D1+D2+D3+D4+D6, D5=5a)
> Önceki tasarım: `docs/blood-test-module.md` (2026-11-01). Bu belge onun yerine geçen
> **sadeleştirilmiş** sürümdür; tıbbi sınır (Bölüm 1) ve kaynak listesi oradan aynen geçerlidir.
> Karşılaştırma notları: Merlin ürün/UX araştırması + Context7 (FHIR R4, unpdf, Supabase).

## 1. Ne değişti (karar özeti)

| Kod | Karar | Eski tasarım | Yeni |
|---|---|---|---|
| D1 | Yedek katalog aralığı yok | 24 belirteç × yedek aralık, cinsiyete bağlı | Yalnız **lab'ın aralığı**. Yoksa "aralık bilinmiyor"; kullanıcı onay formunda kendisi yazabilir |
| D2 | FHIR-hizalı hafif şema + LOINC | `flag: low/high/normal/unknown`, kendi kritik eşiği | `interpretation: L/N/H/LL/HH/unknown` (FHIR v3 ObservationInterpretation); **LL/HH yalnız lab işaretinden**; her belirteçte doğrulanmış LOINC |
| D3 | Birim çevirme ertelendi | Çarpan tablosu | Değer+aralık aynı birimde gelir; trend farklı birim görürse **uyarır**, çevirmez |
| D4 | Tek form | Ayrı manuel giriş / onay ekranı | Manuel giriş = onay ekranı. PDF yalnız bu formu **önceden doldurur** |
| D5=5a | Yerel ayrıştırıcı | pdf-parse sunucuda | **`unpdf` tarayıcıda**: PDF cihazdan hiç çıkmaz, LLM yok, $0 |
| D6 | Dosya saklanmaz | Supabase Storage + "sonra sil" | Dosya **hiç yüklenmez**; RLS 4 ayrı politika (select/insert/update/delete) |

Craft araçları (vectorcraft/photocraft) kullanılmaz: sunucu tarafı tasarım araçlarıdır, PDF'i sunucuya
taşımayı gerektirir. `unpdf` (MIT, serverless PDF.js, 2026-11 güncel) tarayıcıda çalışır.

## 2. KVKK — veri minimizasyonu (tasarımın merkezi)

1. **PDF cihazda kalır.** Metin tarayıcıda çıkarılır; dosya ve ham metin sunucuya/DB'ye/localStorage'a yazılmaz.
2. **Kimlik satırları atılır.** Ayrıştırmadan ÖNCE `redactIdentifiers()` kimlik etiketli satırları
   (Ad Soyad, Hasta, T.C. Kimlik, Protokol, Barkod, Dosya/Hasta No, Doğum Tarihi, Adres, Telefon, E-posta,
   Doktor, Kurum/Hastane/Laboratuvar adı) tamamen siler; kalan metinde 11 haneli TC, telefon ve e-posta maskelenir.
3. **Yalnız yapılandırılmış satır saklanır:** belirteç kodu, LOINC, değer, karşılaştırıcı, birim, aralık, işaret, tarih.
   Ham satır **saklanmaz** (onay ekranında maskeli hâli bellekte gösterilir, sonra atılır). Lab adı saklanmaz.
4. **Açık rıza (m.6):** ilk kayıttan önce bu modüle özel, işaretsiz başlayan onay kutusu.
   Rıza sürümü her raporda (`consent_version`) saklanır = kayıt anındaki rıza kanıtı.
5. **Silme / taşınabilirlik:** tek rapor silme, tümünü silme; hesap silme `lab_results` + `lab_reports`'u siler;
   veri dışa aktarma tahlilleri içerir.
6. **Yurt dışına aktarım (m.9) yok:** LLM çağrısı yok. (Supabase barındırma konumu genel aydınlatma metnindeki
   mevcut duruma tabidir; bu modül yeni bir aktarım kanalı açmaz.)
7. "KVKK %100 uyumlu" iddiası yazılmaz; ticari sürüm öncesi hukuki inceleme gerekir (eski belge 5.4).

## 3. Bileşenler

| Dosya | Sorumluluk | Saf mı |
|---|---|---|
| `src/lib/labs/catalog.ts` | 25 belirteç: kod, LOINC, TR ad, eş anlamlılar, bilinen birimler, ilgili takviye ailesi; `findAnalyte`, `normalizeUnit` | evet |
| `src/lib/labs/interpret.ts` | `parseNumber`, `parseRange`, `parseLabFlag`, `interpret` | evet |
| `src/lib/labs/rules.ts` | 10 deterministik takviye↔belirteç kuralı + kaynaklar, `evaluateLabRules`, acil uyarı | evet |
| `src/lib/labs/redact.ts` | `redactIdentifiers` | evet |
| `src/lib/labs/parse-report.ts` | metin → taslak satırlar + tahlil tarihi | evet |
| `src/lib/labs/pdf-text.ts` | tarayıcıda `unpdf` ile metin çıkarma (dinamik import) | hayır |
| `src/lib/labs/store.ts` | doğrulama, seri/trend, yerel + Supabase depolama | kısmen |
| `src/components/labs-panel.tsx` + `labs.css` | Tahlillerim ekranı (form, kartlar, notlar, trend) | — |
| `src/app/labs/page.tsx` | rota | — |
| `supabase-labs.sql` | iki tablo + 8 RLS politikası | — |

## 4. İşaretleme kuralı (interpret)

Öncelik: **lab işareti > aralıktan hesap > unknown**.
- Lab işareti `HH`/`LL` (veya "kritik/panik") → aynen; acil uyarı tetiklenir.
- Lab işareti `H`/`L` (ya da Yüksek/Düşük, ↑/↓) → aynen.
- Yoksa sayı + aralık: `v < low → L`, `v > high → H`, aralıktaysa `N` (sınırlar dahil, FHIR Range kuralı).
- `<v` karşılaştırıcı: `low != null && v <= low → L`; `low == null && high != null && v <= high → N`; diğer → unknown.
- `>v`: `high != null && v >= high → H`; `high == null && low != null && v >= low → N`; diğer → unknown.
- Aralık yok + lab işareti yok → `unknown` ("aralık bilinmiyor"). Uygulama kendi aralığını/eşiğini **üretmez**.

## 5. Kurallar (eski belge Bölüm 3, metinler aynen; tetikler interpretation'a çevrildi)

D3↔25-OH D (L) · Demir↔Ferritin (L) · Demir↔Hb (L) · B12↔B12 (L) · B12↔MMA (H) · Mg↔serum Mg (her ölçüm) ·
Omega-3↔TG (H) · Çinko↔Bakır (L) · Biotin↔TSH (her ölçüm) · Kalsiyum↔serum Ca (L veya H).
LL/HH olan her değer için ayrıca: "Bu değer için vakit kaybetmeden hekiminize başvurun."
Kaynaklar: NIH ODS (D, B12, demir, Mg, omega-3, çinko, Ca, bakır), FDA biotin uyarısı, MedlinePlus (ferritin, Hb).

## 6. Veri modeli

`lab_reports(id, user_id, taken_on date, source 'manual'|'pdf', consent_version, created_at)`
`lab_results(id, report_id, user_id, analyte_code, loinc, value numeric, comparator '<'|'>'|null, unit,
ref_low, ref_high, ref_text, interpretation 'L'|'N'|'H'|'LL'|'HH'|'unknown', lab_flag, created_at)`
RLS: her tabloda select/insert/update/delete ayrı politika, `auth.uid() = user_id`; `lab_results` insert/update
ayrıca raporun sahibini kontrol eder. Cascade: auth.users → lab_reports → lab_results.

## 7. Kapsam dışı (bilinçli)
Fotoğraf/taranmış PDF (Faz 2, vision), birim çevirme, optimal aralık, biyolojik yaş, e-Nabız entegrasyonu,
sağlık özeti PDF'ine ekleme (Faz 3), mağaza/affiliate (ayrı beyin fırtınası).
