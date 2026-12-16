# Faz 5 — Yaşayan Bugün (three.js), sakin açılış, AI Kullanım Danışmanı

> **For agentic workers:** superpowers:executing-plans. Her görev testiyle ve doğrulamasıyla biter.
> Dal: `feat/today-living-ai` (main'e doğrudan yazma). Spec kaynağı: kullanıcı isteği (2026-12-16) + tasarım raporu `/root/.hermes/files/2026-12-14-longevity-design-review.md`.

## Amaç
1. **Bugün ekranı "yaşayan" ve premium hissettirsin:** three.js tabanlı hero aurora + menüde canlı marka orb'u + kart çerçevelerinde işaretçi ışığı (spotlight).
2. **Varsayılan açılış sakin olsun:** saat grupları (Sabah/Öğle/Akşam/Gece) **kapalı** gelsin; kullanıcı açtığını `localStorage`'da hatırlasın.
3. **AI Kullanım Danışmanı:** her takviye için kişiselleştirilmiş (yaş, boy, kilo, cinsiyet + liste) kullanım şekli/saati önerisi (yemekle, kahveden ayrı, sabah/akşam gerekçesiyle) + "Saati uygula" ile plana yazma.

## Global Kısıtlar (önceki fazlardan devam)
- Min font 12px; izinli radius {0,6,10,12,14,18,20,22,999}; `backdrop-filter` yok; `infinite` CSS animasyonu yok; neon/glow yok; emoji yok; `sen` hitabı.
- Sabit hex/rgb yok: bileşen CSS ve TSX'te yasak (globals.css + `src/lib` hariç). Degrade yalnız token duraklı (`var(--…)`/`color-mix(var(--…))`/transparent); box-shadow yalnız `var(--shadow-*)`/none.
- Inline `style={{` yok (zorunlu dinamik ölçü: ring çizgisi `strokeDashoffset`, progress genişliği, R3F `<Canvas>` boyut stili istisna).
- Sadece `npm test` (28+) yeşil, `npx tsc --noEmit` temiz, `npm run build` temiz. Yeni bağımlılıklar: `three@^0.187.0`, `@react-three/fiber@^9.8.2`, `@react-three/drei@^10.7.9` (yalnız gerekliyse; drei şart değilse kurmadan bırak).
- Dev sunucu başlatma; push/deploy yok. Test dosyaları Node native assert (`scripts/test-*.cjs`).

---

## BÖLÜM 1 — Three.js "yaşayan Bugün"

### 1.1 Hero aurora sahnesi (`src/components/three/hero-aura.tsx`, `src/lib/three/palette.ts`)
- `'use client'`; `@react-three/fiber` `<Canvas dpr={[1, 1.5]} gl={{ alpha: true, antialias: false, powerPreference: 'low-power' }} frameloop={...}>`; tam kaplayan 2x2 düzlem `shaderMaterial`:
  - Fragment: 3-4 oktavlık yumuşak gürültü (hash/value noise, GLSL) ile **iki renk arasında akan "mürekkep" bulutu**: `uColorA` = tema `--primary`, `uColorB` = zaman tonu (`--t-morning/--t-midday/--t-evening/--t-night`), alfa ≤ 0.55, kenarlara doğru yumuşak sönüm (vignette), ince kağıt greni (düşük genlikli gürültü). Neon/parlak cyan yok.
  - Uniform'lar: `uTime`, `uProgress` (0..1 ring yüzdesi), `uPointer` (float2, parallax: ±0.15), `uReduced` (0/1 — statik kare).
  - Renk çözümü: `getComputedStyle(document.documentElement).getPropertyValue('--primary')` vb.; tema değişince (`data-theme` attribute MutationObserver) yeniden oku. Fallback renkler `src/lib/three/palette.ts` içinde (src/lib hex muaf).
  - Hareket: `useFrame`; `prefers-reduced-motion: reduce` → `uReduced=1`, `uTime` sabit, frameloop="demand". `document.hidden` veya IntersectionObserver dışı → frameloop="demand"; dönünce "always". Pointer paralaks `onPointerMove` ile hedefe yumuşak (lerp) oturur.
  - WebGL yoksa/hata olursa: hiç çizme (bileşen `null` döner; hero yine token'lı `linear-gradient` ile şık görünür). `useEffect` ile `webgl` bağlam testi; R3F hatası için küçük error boundary.
- Kullanım: `src/app/dashboard/page.tsx` içinde `dynamic(() => import('@/components/three/hero-aura'), { ssr: false })`; yalnız Bugün ekranında yüklenir (diğer sayfaların bundle'ına girmez).
- Test (saf): `scripts/test-three-hero.cjs` — `palette.ts` saf fonksiyonları (resolveThreeColors(cssColors) → [r,g,b] 0..1; bool→ uniform; hex→rgb) test edilir; ayrıca statik kontroller: `hero-aura.tsx` `'use client'` içerir, `dynamic(... ssr:false)` dashboard'da, `prefers-reduced-motion` ve IntersectionObserver kodu var.

### 1.2 Hero düzeni (Bugün üst bloğu)
- `.dv-hero` kartı (radius `--r-card`, `border:1px solid var(--line)`, `box-shadow: var(--shadow-card)`, `position:relative; overflow:hidden;`); sahne absolute kaplar, içerik `z-index:1` ve okunur kalır (shader alfası düşük + gerekiyorsa `var(--surface)` token'lı yumuşak örtü katmanı).
- İçerik: sol üstte tarih (13px, `--text-3`), altında "**Günaydın, Volkan**" (30/600, `-0.02em`, `text-wrap: balance`), altında özet: "`2/4` alındı · sıradaki: 21:30"; sağda **ilerleme halkası** (SVG 76px, stroke 7, track `--line`, dolu `--primary` `stroke-linecap round`, center `2/4` mono 18/600; `aria-label` metinle) ve altında küçük "Bugünkü plan" etiketi.
- Zaman dilimine göre `data-tone` (morning/midday/evening/night) → hero tint token'ı ve shader'ın `uColorB`'si değişir (saate göre: 05–11 morning, 11–16 midday, 16–21 evening, kalan night). `toneForHour(hour)` `src/lib/today.ts`'te saf fonksiyon + test.
- Mobil 390px: içerik yığılır (başlık 26-30px), halka sağ üstte kalır veya başlık altına geçer, yatay taşma yok.

### 1.3 Menüde canlı marka orb'u (`src/components/three/brand-orb.tsx`)
- Yalnız masaüstü yan menüde (≥1024px) marka işaretinin yerinde 36px `<canvas>`; `three` **dinamik import** (statik `import ... from 'three'` yok) ve `requestIdleCallback`/`setTimeout` ile mount sonrası yüklenir; düşük maliyetli sahne: yavaş dönen, hafif "nefes alan" yumuşak ışıklı ikosahedron/küre (shader veya standart materyal + iki ışık); `prefers-reduced-motion` → çizim yok, statik SVG marka kalır; unmount'ta renderer.dispose() + context kaybı temizliği.
- Marka adı "Longevity" kalır; orb dekoratif (`aria-hidden`), yüklenemezse statik SVG görünür.

### 1.4 Kart çerçevelerinde işaretçi ışığı (spotlight)
- `.dv-card` (ve `mood-card`) için `onPointerMove` ile `--mx/--my` CSS değişkeni (yüzde); `::before` katmanı `background: radial-gradient(220px circle at var(--mx,50%) var(--my,0%), color-mix(in srgb, var(--primary) 10%, transparent), transparent 65%);` düşük opaklık, hover'da görünür; `onPointerLeave` ile sıfırla; dokunmatikte etkisiz.
- `.dv-card` hover: `transform: translateY(-1px)` + `box-shadow: var(--shadow-float)` geçişi 200ms `var(--ease)` (reduced-motion'da kapalı).

### 1.5 Test/lint
- `test-design-lint.cjs`: `hero-aura.tsx`/`brand-orb.tsx` gibi three dosyaları da hex/rgb yasağına tabi (lib/three hariç); `radial-gradient` token'lı izinli; `infinite` yasak (JS animasyonu serbest).
- `test-three-hero.cjs` (yukarıdaki saf + statik kontroller).

---

## BÖLÜM 2 — Sakin açılış: gruplar kapalı başlar

- `src/lib/today.ts`: `readCollapsed(raw)` → geçerli JSON nesnesi döndür; **varsayılan duruş: kapalı**. `isGroupCollapsed(map, name)` → `map[name] !== false` (yani kayıt yoksa `true` = kapalı). `toggleCollapsed(map, name)` → açık/kapalı çevirir (açılınca `false` yazılır).
- `dashboard/page.tsx`: ilk render'da tüm gruplar kapalı (`aria-expanded="false"`, `aria-controls`), liste `hidden`/render dışı; başlıkta sayaç (`0/3`) ve zaman ikonu görünür kalır; kullanıcı açtığı grup açık kalır (localStorage).
- `scripts/test-today.cjs`: yeni varsayılan davranışı test et (kayıt yok → kapalı; `{"Sabah":false}` → Sabah açık, diğerleri kapalı; toggle; bozuk JSON → hepsi kapalı).

---

## BÖLÜM 3 — AI Kullanım Danışmanı

### 3.1 Saf katman `src/lib/usage-advisor.ts`
- Mevcut `usage-recommendations.ts` kayıtlarına `slot` (`'Sabah'|'Öğle'|'Akşam'|'Gece'|'Fark etmez'`) ve `times: string[]` (HH:MM) ekle (D3 08:00 Sabah; K2 08:00; Omega-3 12:30 Öğle; Magnezyum 21:30 Akşam; Demir 07:30 Sabah aç; B12/B kompleks 08:00; C 08:00; Çinko 08:00; Kalsiyum 19:30 Akşam; CoQ10 08:00; Kreatin 08:00; Melatonin 22:00 Gece; Probiyotik 07:45 Sabah; Folat 08:00).
- Tipler: `AdviceItem { id, slot, times, summary (≤120), why (≤280), food (≤160), spacing: string[] (≤4, her biri ≤120), cautions: string[] (≤3, ≤160), source: 'ai'|'rules' }`.
- `ruleAdviceItem(supp): AdviceItem | null` — `recommendationFor` + slot/times'tan üretir (source 'rules').
- `parseAdviceResponse(raw, ids): AdviceItem[]` — güvenilmeyen model çıktısı sanitizasyonu: bilinmeyen id'leri atar, slot'u izinli kümeye indirger (değilse 'Fark etmez'), `times`'ı `isValidTime` ile filtreler (en çok 4), metinleri kırpar, dizi limitlerini uygular, `source:'ai'` yapar; bozuk/eksik alanı olan öğeyi atar.
- `mergeAdvice(aiItems, supplements): AdviceItem[]` — AI öğesi yoksa rules ile tamamla; ikisi de yoksa o ürün için öneri yok.
- `adviceCacheKey(profile, supplements): string` (FNV-1a, profil+liste imzası), `isAdviceFresh(generatedAt, now)`, `ADVICE_TTL_MS = 24*60*60*1000`.
- Test `scripts/test-usage-advisor.cjs`: kural eşlemeleri (D3→Sabah, Magnezyum→Akşam, Melatonin→Gece, bilinmeyen→null), parse sanitizasyonu (kötü id/slot/saat/uzun metin), merge, cache anahtarı kararlılığı (girdi değişince değişir), tazelik.

### 3.2 API rotası `src/app/api/ai/advice/route.ts`
- `POST`; mevcut `/api/ai/route.ts` kalıbı: `isAIConfigured()`, Supabase JWT zorunluluğu (demo değilse), IP rate limit (ör. 10/dk), gövde: `{ supplements: [{id,name,dosage,frequency,time_of_day,schedule}], profile: HealthProfile|null }`.
- Doğrulama: en çok 40 takviye; ad ≤120, doz/sıklık ≤80, `time_of_day` ∈ {Sabah,Öğle,Akşam,Gece,'',Diğer}; `schedule` geçerli HH:MM ≤4; profil `parseHealthProfile` ile (fırlatırsa 400).
- Sistem: `ASSISTANT_POLICY` + knowledge bağlamı (`buildKnowledgeContext(names)`) + sağlık bağlamı (`buildHealthContext(profile)`); ürün listesi id'li satırlar.
- Kullanıcı mesajı: her takviye için **yalnız JSON** döndür: `{"items":[{"id","slot","times","summary","why","food","spacing":[],"cautions":[]}]}`. Kurallar: genel/kaynaklı bilgi (NIH ODS düzeyi), kişisel doz/teşhis yok; yaş/kilo/cinsiyet bağlamı yalnız genel ifadelerde ("yaş/cinsiyet bilgin ... için genel bilgi"); "magnezyum akşam alınması gevşemeye/uykuya yardımcı olabilir" gibi temkinli dil; kahve/çay ile demir/çinko 1–2 saat ayrımı; D3 yağlı öğün; öğün önerileri; her öneri kısa (summary ≤100 karakter); uydurma kaynak/URL yok; "tıbbi tavsiye değil" gereksiz tekrar yok.
- `askAI` cevabından JSON ayıklama (kod bloğu temizliği, ilk `{`–son `}`), `parseAdviceResponse`; hata → `{ ok:false, error }` 502.
- Cevap: `{ ok:true, items, model, generatedAt }`.
- Test: `scripts/test-usage-advisor.cjs` içinde route dosyası statik kontrolleri (isAIConfigured, auth, rate limit, parseAdviceResponse importu) + rotanın varlığı.

### 3.3 İstemci veri katmanı (`src/lib/usage-advisor-client.ts` — ya da `data.ts` içinde)
- `getUsageAdvice(): Promise<{items, cached:boolean, profileUsed:boolean}>` — `listSupplements()` + `loadProfile()`; profil yalnız `healthProfileFrom(profile)` (izin yoksa null — AI'ya gitmez); localStorage cache `biotrack.usage.advice.v1` `{key, generatedAt, items}`; taze ise döndür; değilse `POST /api/ai/advice` (remote modda `Authorization: Bearer <supabase token>` — `askAssistant` ile aynı kalıp); başarısızsa kural tabanlı öğeler (source:'rules') döndür `{fallback:true}`.
- `applyAdvice(id, advice): Promise<boolean>` — `updateSupplement(id, { time_of_day: slot !== 'Fark etmez' ? slot : mevcut, schedule: times })`.
- Yeni supabase/tablo YOK (mevcut `supplements` alanları kullanılır).

### 3.4 Arayüz
- **Takviyeler sayfası** (`src/app/supplements/page.tsx` + CSS):
  - Sayfa başında "Kullanım danışmanı" kartı: sol icon badge (lucide Sparkles) + başlık + kısa açıklama ("Yaş, kilo, boy ve cinsiyetine göre kişisel kullanım önerileri — genel bilgi, tıbbi tavsiye değil.") + sağda **"Önerileri al / Yenile"** butonu. Profil özet çipleri (yaş · boy · kilo · cinsiyet) ya da izin kapalıysa "AI profilinle çalışmıyor — Profil'den izin ver" linki (`/profile`). Yükleniyor iskeleti (skeleton), hata → "Genel kurallar gösteriliyor" notu.
  - Her takviye kartında (öneri varsa) bir **"Kullanım önerisi"** bloğu: `summary` (kalın), `why` (1-2 satır), minik satırlar: yemek (Utensils ikonu) `food`, ayrım (Timer/Clock) `spacing`, dikkat (AlertTriangle) `cautions`; köşede `AI` ya da `Kural` mikro etiketi; **"Saati uygula"** butonu (mevcut `time_of_day`/`schedule` farklıysa; tıklayınca `applyAdvice` + aria-live "Uygulandı: Sabah 08:00"). Zaman ikonu renkli rozet (t-* token'ları).
  - Uygulanmış ürünlerde tekrar uygulama gerekmez (buton "Uygulandı" pasif durum veya gizli).
- **Dashboard hero** altında opsiyonel ince satır: "Kullanım danışmanından öneri al → /supplements" (yalnız öneri önbelleği boşsa mı? basit link yeterli; ekstra istek yok).
- **Interactions** sayfası: mevcut `recommendationsFor` listesi korunur; slot bilgisi varsa gösterilir.
- Erişilebilirlik: buton/çipler `aria-*`, yükleniyor `aria-busy`, sonuç `aria-live="polite"`.

### 3.5 Testler
- `scripts/test-usage-advisor.cjs` (yukarıdakiler + client yardımcılarının saf parçaları: `adviceForSupplementsMap(items)`).
- Mevcut testler kırılmaz (usage-recommendations kayıtlarına alan eklemek kırıcı değil — `match`, `label`, `timing`, `food`, `synergy`, `caution`, `source` korunur).
- `test-design-lint` yeni CSS'lerde geçer.

---

## Doğrulama (final)
1. `npm test` (tüm dosyalar) — yeşil. 2. `npx tsc --noEmit` — temiz. 3. `npm run build` — temiz.
4. Ekran görüntüleri: Bugün (açık/koyu/mobil), Takviyeler (danışman kartı + öneri), onboarding; hero'da WebGL tuvalinin göründüğünü `document.querySelector('canvas')` ile doğrula (headless'ta SwiftShader).
5. `git status` temiz; commit'ler anlamlı gruplar.
