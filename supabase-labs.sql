-- LongevityAI — Kan Tahlili modülü şeması (lab_reports + lab_results)
-- Supabase Dashboard → SQL Editor'da bir kez çalıştırın. Idempotent (tekrar güvenlidir).
-- spec: docs/superpowers/specs/2026-12-02-kan-tahlili-design.md Bölüm 6
-- KVKK: dosya/PDF saklanmaz; yalnız yapılandırılmış satırlar. Cascade: auth.users → lab_reports → lab_results.

-- ── 1) Rapor başlığı ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS lab_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  taken_on        DATE NOT NULL,
  source          TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','pdf')),
  consent_version TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lab_reports_user ON lab_reports(user_id, taken_on);

-- ── 2) Tahlil satırları ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS lab_results (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id      UUID NOT NULL REFERENCES lab_reports(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  analyte_code   TEXT NOT NULL,
  loinc          TEXT,
  value          NUMERIC,
  comparator     TEXT CHECK (comparator IS NULL OR comparator IN ('<','>')),
  unit           TEXT,
  ref_low        NUMERIC,
  ref_high       NUMERIC,
  ref_text       TEXT,
  interpretation TEXT NOT NULL DEFAULT 'unknown' CHECK (interpretation IN ('L','N','H','LL','HH','unknown')),
  lab_flag       TEXT CHECK (lab_flag IS NULL OR lab_flag IN ('L','H','LL','HH')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lab_results_report ON lab_results(report_id);
CREATE INDEX IF NOT EXISTS idx_lab_results_user ON lab_results(user_id, analyte_code);

-- ── 3) RLS: her tabloda 4 ayrı politika (select/insert/update/delete) ─
ALTER TABLE lab_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_results ENABLE ROW LEVEL SECURITY;

-- lab_reports
DROP POLICY IF EXISTS "lab_reports select own" ON lab_reports;
CREATE POLICY "lab_reports select own" ON lab_reports FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "lab_reports insert own" ON lab_reports;
CREATE POLICY "lab_reports insert own" ON lab_reports FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "lab_reports update own" ON lab_reports;
CREATE POLICY "lab_reports update own" ON lab_reports FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "lab_reports delete own" ON lab_reports;
CREATE POLICY "lab_reports delete own" ON lab_reports FOR DELETE USING (auth.uid() = user_id);

-- lab_results: user_id kendi + insert/update ayrıca raporun sahibi olmalı
DROP POLICY IF EXISTS "lab_results select own" ON lab_results;
CREATE POLICY "lab_results select own" ON lab_results FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "lab_results insert own" ON lab_results;
CREATE POLICY "lab_results insert own" ON lab_results FOR INSERT WITH CHECK (
  auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM lab_reports r WHERE r.id = report_id AND r.user_id = auth.uid()
  )
);
DROP POLICY IF EXISTS "lab_results update own" ON lab_results;
CREATE POLICY "lab_results update own" ON lab_results FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
  auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM lab_reports r WHERE r.id = report_id AND r.user_id = auth.uid()
  )
);
DROP POLICY IF EXISTS "lab_results delete own" ON lab_results;
CREATE POLICY "lab_results delete own" ON lab_results FOR DELETE USING (auth.uid() = user_id);
