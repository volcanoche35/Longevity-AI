# Eczane Defteri — tasarım kimliği ve anti-AI-slop temizliği (Uygulama Planı)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Adım adım ilerle; her görev kendi testi ve doğrulamasıyla biter.

**Goal:** LongevityAI'nın "AI tasarımı" hissini kaynağında kes: veri dürüstlüğü çelişkilerini kapat, emoji/parıltı/degrade/döngüsel animasyonları temizle, tek bir "Eczacı defteri" kimliği (açık kâğıt zemin + çam yeşili mürekkep + IBM Plex Sans/Mono) kur, navigasyonu 4 sekmeye sadeleştir.

**Architecture:** Tek kaynak ilkesi — veri dürüstlüğü cümleleri `src/lib/`'de saf fonksiyonlardan gelir; renk/tipografi/boşluk `globals.css` (tokens) üzerinden türetilir; bileşen CSS'lerinde sabit hex, degrade, parıltı, sonsuz animasyon ve 12px altı yazı bulunmaz; yaptırımlar `scripts/test-design-lint.cjs` + `scripts/test-no-emoji.cjs` + `scripts/test-contrast.cjs` ile makine tarafından denetlenir.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind v4 (postcss), saf CSS dosyaları, lucide-react (yeni), Node assert testleri (`scripts/test-*.cjs`).

**Spec:** `/root/.hermes/files/2026-12-14-longevity-design-review.md` (§2 denetim, §3 tasarım dili, §4 yol haritası)

## Global Constraints

- Dal: `feat/design-eczaci-defteri`. `main`'e doğrudan yazma; push/deploy YOK (sabah sahibi karar verecek).
- Hitap: her yerde **sen** (siz → sen).
- Minimum `font-size`: **12px**. Yasak değerler: 9, 9.5, 10, 10.5, 11, 11.5, 12.5, 13.5.
- Tipografi: **IBM Plex Sans** (400/500/600) + **IBM Plex Mono** (500, yalnız saat/doz/tahlil sayıları). Fraunces ve DM Sans kaldırılır. `font-variant-numeric: tabular-nums`.
- Ölçek (boyut/satır yüksekliği): display 30/36 · h1 24/30 · h2 20/28 · title 17/24 · body 16/24 · small 14/20 · caption 12/16.
- Yarıçap: yalnız 6, 10, 14, 999. Boşluk: 4, 8, 12, 16, 20, 24, 32, 40, 56.
- Yasak CSS: `background-clip: text`, `backdrop-filter`, `filter: drop-shadow`, `infinite` animasyon, `linear-gradient`/`radial-gradient` süs olarak. Gölge yok; 1px `--line` yeter.
- Renk sadece anlam taşır: alındı/ana aksiyon = çam yeşili, dikkat = warn, silme/hata = danger, bilgi/kaynak = info.
- Emoji yok: `src/**/*.{ts,tsx}` içinde emoji karakteri bulunmaz; ikonlar **lucide-react** (1.5px çizgi, 20/24px).
- Kopya: üslup "denetçiye değil kullanıcıya"; feragat sayısı 18 → ≤ 4; kart başına tekrar yok.
- Bileşenlerde yeni inline `style={{` yok (AGENTS kural 9) — istisna: dinamik ölçü (progress genişliği) gibi zorunlu yerler.
- Her faz sonunda: `npm test` yeşil, `npx tsc --noEmit` temiz, `npm run build` başarılı.
- Testler Node native `assert` — `scripts/test-*.cjs` kalıbı; framework eklenmez.

---

## Faz 1 — "AI izlerini sil" + veri dürüstlüğü (A)

### Task 1: Tek depolama-dürüstlüğü bildirimi
**Files:** Create `src/lib/storage-notice.ts`, `scripts/test-storage-notice.cjs`; Modify `src/components/profile-editor.tsx:114,150`, `src/components/wellness-panel.tsx:350-351,686`, `src/app/dashboard/page.tsx:403` (ve `:491-503` gizlilik paragrafları → tek link).
**Interfaces:** `export type StorageMode = 'demo' | 'local' | 'remote'`; `export function storageNotice(mode: StorageMode): string` — demo: "Test sürümü · kayıtlar bu cihazda tutulur."; remote: "Kayıtlar güvenli hesabında (Supabase) saklanır."; local: "Kayıtlar yalnız bu cihazda tutulur.". `storageMode(remote: boolean, demo: boolean): StorageMode`.
**Steps:** test yaz (3 mod + panel/sayfa tutarlılığı grep), kırmızı gör, modülü yaz, kullanan bileşenleri bağla, test+tsc+build, commit.

### Task 2: Etkileşim sayıları tek kaynaktan
**Files:** Modify `src/lib/interaction-review.ts` (veya `supplement-interactions.ts` — mevcut hesabı barındıran yer), `src/components/interaction-panel.tsx:53`, `src/app/interactions/page.tsx:35,67`; Test `scripts/test-interaction-review.cjs` genişlet.
**Interfaces:** `export function summarizeInteractions(pairs): { conflicts: number; synergies: number }` — panel ve sayfa aynı fonksiyondan beslenir; "1 kaynaklı olası etkileşim" ↔ "0 çatışma · 1 sinerji" çelişkisi biter (sayılar aynı girdide aynı).
**Steps:** önce testi genişlet (kırmızı), ortak fonksiyon, iki çağrı yeri, yeşil, commit.

### Task 3: Emoji → lucide-react
**Files:** `npm i lucide-react`; Create `src/components/icon.tsx` (emoji→ikon eşlemesini merkezde toplayan ince sarmalayıcı, `size`, `strokeWidth=1.5`); Modify `src/app/supplements/page.tsx:19-28,147,210,313,319,328`, `src/app/interactions/page.tsx:41-152`, `src/app/chat/page.tsx:75,103,157,160`, `src/app/dashboard/page.tsx:113-117,346,351,468`, `src/app/onboarding/page.tsx:10-30`, `src/components/*` (emoji geçenler), `src/lib/knowledge.ts:26-89` (icon alanı lucide adına döner); Create `scripts/test-no-emoji.cjs`.
**Steps:** test (emoji regex 0 sonuç, `_archive` hariç), kırmızı gör, eşleme + değişim, yeşil, commit.

### Task 4: Parıltı/degrade/animasyon temizliği + statik marka işareti
**Files:** Create `scripts/test-design-lint.cjs`; Modify `src/components/brand-mark.css`, `src/components/brand-mark.tsx`, `src/components/mood-glow.tsx` (kaldır + kullanımdan çıkar), `src/components/mobile-app.css:2,17-25`, `src/app/interactions/interactions.css:35-38`, `src/app/onboarding/onboarding.css:8-10,64-66`, `src/components/dashboard-v3.css:11,42,125,336,394,454,701,749,769`, `src/app/globals.css` (animasyonlar).
**Interfaces:** brand-mark → tek statik SVG "eczane damgası" monogramı (daire + L/artı motifi; `currentColor`, animasyon/parıltı yok). Logo iki yerde aynı bileşen.
**Steps:** lint testi (CSS+TSX'te yasak desenler; `_archive` hariç), kırmızı, temizlik, yeşil, commit.

### Task 5: Chat ekranını token'lara bağla + kontrast
**Files:** Modify `src/app/chat/page.tsx:90-160`, Create `src/components/chat.css`; Test: lint (chat/page.tsx'te hex yok), kontrast testi.
**Steps:** sabit hex'ler/degradesi/`animate-bounce` kalkar; kullanıcı balonu `--primary-soft` zemin; model adı kullanıcıya gösterilmez (bilgi sheet'ine taşınır); uyarı 12px ve ≥4.5:1; commit.

### Task 6: 12px taban + yarıçap/ölçek normalizasyonu
**Files:** tüm `src/**/*.css`, TSX `text-[NNpx]` kullanımları; Test: `scripts/test-design-lint.cjs` (font-size<12 yasak; izinli boyutlar {12,14,16,17,20,24,30,36,64(karşılama ikonu değilse yok)}).
**Steps:** CSS'te 9–11.99 → ilgili ölçek basamağı (çoğu 12); 12.5/13 → 14 veya 12 (bağlama göre); radius 19 değer → 6/10/14/999; yeşil, screenshots, commit.

### Task 7: Hitap + bilgi mimarisi + ölü kod
**Files:** `src/components/reminders-panel.tsx`, `src/app/information/page.tsx` (siz→sen); `src/app/supplements/page.tsx` (grup sırası Sabah→Öğle→Akşam→Gece); `src/app/labs/page.tsx` ("← Günlüğüm" kalkar); `src/app/dashboard/page.tsx:314-316,388-391` (tekrarlanan saat etiketi ve "Vücudum" çipi kalkar); ölü anatomi: `src/components/anatomy-hero.tsx`, `src/components/anatomy/*`, kullanılıyorsa `src/lib/anatomy*.ts`; `package.json`'dan `three`, `@react-three/fiber`, `@react-three/drei` çıkar.
**Steps:** grep kanıtı (kullanılmayan import yok), test+tsc+build, commit.

---

## Faz 2 — Kimlik: token sistemi, 2 tema, tek font (B)

### Task 8: Token seti + 2 tema + IBM Plex
**Files:** `src/app/globals.css` (tema blokları), `src/lib/themes.ts`, `src/components/theme-selector.tsx`, `src/app/layout.tsx:20-25`, `src/components/theme-selector.css`; Create `scripts/test-themes.cjs`, `scripts/test-contrast.cjs`.
**Palet (açık, varsayılan):** `--bg:#FBFAF7 --bg-deep:#F3F1EB --bg-2:#F3F1EB --bg-3:#F3F1EB --surface:#FFFFFF --surface-2:#F7F5F2 --input-bg:#FFFFFF --popover-bg:#FFFFFF --line:#E4E0D6 --input-border:#CFC9BC --popover-border:#CFC9BC --primary:#2E7D71 --vital:#2E7D71 --electric:#2B5C8A --primary-soft:#EAF3F1 --amber:#8A5A00 --magenta:#B3261E --magenta-deep:#B3261E --alert:#B3261E --warn:#8A5A00 --text:#1C211F --text-2:#3F4744 --text-3:#646D69 --placeholder:#7A827E --nav-text:#3F4744 --overlay:rgba(28,33,31,.03) --overlay-2:rgba(28,33,31,.02) --grade-a:#2E7D71 --grade-b:#8A5A00 --grade-c:#B3261E`
**Palet (koyu, `data-theme=\"dark\"`):** `--bg:#121614 --bg-deep:#0D110F --bg-2:#161B19 --bg-3:#1A1F1D --surface:#1A1F1D --surface-2:#202623 --input-bg:#141917 --popover-bg:#1E2421 --line:#2A302D --input-border:#3A423E --popover-border:#3A423E --primary:#6FC2B3 --vital:#6FC2B3 --electric:#8FB0D0 --primary-soft:#1E3A34 --amber:#E0B25C --magenta:#E5736A --magenta-deep:#E5736A --alert:#E5736A --warn:#E0B25C --text:#ECEFEC --text-2:#B4BCB8 --text-3:#8C9490 --placeholder:#7F8A85 --nav-text:#B4BCB8 --overlay:rgba(255,255,255,.04) --overlay-2:rgba(255,255,255,.02) --grade-a:#6FC2B3 --grade-b:#E0B25C --grade-c:#E5736A`
**Interfaces:** `THEMES = [{id:'light',name:'Açık',mode:'light',preview:[...]},{id:'dark',name:'Koyu',mode:'dark',preview:[...]}]`, `DEFAULT_THEME='light'`; eski 10 tema id'si yüklüyse: `kagit/kum/nane/lavanta → 'light'`, `indigo/zeytin/venedik/okyanus/erik/narenciye → 'dark'` (localStorage göçü, `getStoredTheme` içinde).
**Font:** `layout.tsx` Google Fonts linki IBM Plex Sans (400;500;600) + IBM Plex Mono (500); `globals.css` `body font-family:'IBM Plex Sans'...`; `.font-display {font-family:inherit; letter-spacing:0}`; `--serif` yok.
**Test:** `test-themes.cjs` (2 tema, göç eşlemesi, DEFAULT light); `test-contrast.cjs` (metin/zemin çiftleri ≥4.5, UI ≥3 — WCAG hesabı saf fonksiyonla).
**Steps:** test kırmızı, token'lar, fontlar, selector, tsc+build, ekran görüntüsü, commit.

### Task 9: Sabit renkleri token'lara çevir, kart dilini sadeleştir
**Files:** `src/components/dashboard-v3.css` (1008 satır — degrade/glow/override blokları dahil temizlenir veya `today.css` olarak sadeleştirilir), `src/components/wellness.css`, `reminders.css`, `labs.css`, `settings.css`, `interaction-panel.css`, `usage-disclosure.css`, `app-nav.css`, `mobile-app.css`, `brand-mark.css`, `onboarding.css`, `src/app/auth/*.css` (varsa) ve TSX'lerdeki sabit hex'ler (~82).
**Kural:** açık temada okunmayan `rgba(255,255,255,.x)` zeminler `var(--overlay)`ye; kart = `background:var(--surface); border:1px solid var(--line); border-radius:14px; box-shadow:none`; input = `var(--input-bg)`, `1px var(--input-border)`, radius 10.
**Test:** `test-design-lint.cjs`'e "bileşen CSS/TSX'inde (globals.css hariç) hex sabiti yok" kuralı eklenir; `npx tsc --noEmit`; 11 sayfa 1440+390 ekran görüntüsü ile görsel kontrol (açık + koyu).
**Steps:** uygula, test, build, ekran görüntüleri, düzeltme turu, commit.

---

## Faz 3 — Navigasyon ve Bugün ekranı (C'nin güvenli kısmı)

### Task 10: 4 sekme + masaüstü yan menü + avatar menüsü
**Files:** `src/lib/nav.ts`, `src/components/app-nav.tsx`, `src/components/app-nav.css`, `src/app/app-shell.tsx`, `src/components/customize-button.tsx` kullanımı (7 sayfa), `src/app/settings/page.tsx`; Test: `scripts/test-nav.cjs` güncelle.
**Interfaces:** `NAV_TABS = [TODAY, SUPPLEMENTS, LABS, CHAT]` (Bugün, Takviyeler, Tahlillerim, Asistan); `NAV_GROUPS` + `NAV_ACCOUNT` tüm rotaları korur (test-nav tüm rotaları NAV_ALL'da ister); `CustomizeButton` çağrıları kaldırılır, tercihler Ayarlar'da kalır; ≥1024px solda 240px yan menü, alt bar gizli.
**Steps:** test-nav'ı yeni tasarıma göre yaz (kırmızı), uygula, yeşil, ekran görüntüsü (1440 + 390), commit.

### Task 11: Bugün ekranı sadeleştirme
**Files:** `src/app/dashboard/page.tsx`, `src/components/dashboard-v3.css`/`today.css`, `src/components/mobile-app.css`; Test: ilgili testler + lint.
**Değişimler:** başlık = tarih + "Bugün" (display); altında özet satırı "**2/4** alındı · sıradaki: 21:30" + 4px ilerleme çubuğu; metrik şeridi (`4 ENVANTER · 0/4 BUGÜN …`) kalkar; ruh hali halesi zaten yok; zaman gruplarında satırda tekrar eden "Sabah" etiketi kalkar, solda mono saat; akşam değerlendirmesi kompakt kart olarak kalır (16:00 sonrası öne çıkar); "Vücudum" çipi yok; iki gizlilik paragrafı → tek "Verilerin nerede?" linki (/information); selefli "Tahlillerim özeti" varsa veri yoksa tek satır link.
**Steps:** uygula, test+build, ekran görüntüsü (1440+390), commit.

---

## Doğrulama (her faz sonunda + final)
1. `npm test` — tüm `test-*.cjs` yeşil.
2. `npx tsc --noEmit` — temiz.
3. `npm run build` — hatasız.
4. Ekran görüntüleri: 11 sayfa 1440px + 3 sayfa 390px, açık ve koyu tema; `vision_critique.py` ile en az 4 ekran kontrolü.
5. `git status` — yalnız hedef dosyalar; `git log` faz başına anlamlı commit'ler.
6. Repo'ya plan + tasarım raporu dışında belge eklenmez; sır dosyalarına dokunulmaz.
