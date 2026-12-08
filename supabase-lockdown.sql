-- ============================================================
-- LongevityAI GÜVENLİK KİLİDİ (RLS) — idempotent, tek seferlik
-- Amaç: "rls_disabled_in_public" uyarısını kapat.
--       Katalog tabloları: herkese YALNIZ OKUMA (yaz/sil kapalı).
--       subscription_summary: güvene alınır.
-- Çalışan uygulamayı BOZMAZ (referans okumaları korunur).
-- Supabase > SQL Editor > yapıştır > Run
-- ============================================================

-- 1) Referans/katalog tabloları: RLS aç + yalnız SELECT izni (INSERT/UPDATE/DELETE kapalı)
DO $$
DECLARE
  t text;
  cats text[] := ARRAY[
    'biomarker_definitions','biomarker_interactions','biomarker_references',
    'ingredients','ingredients_catalog','medical_rules','supplements_library'
  ];
BEGIN
  FOREACH t IN ARRAY cats LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=t) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'public_read', t);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (true)', 'public_read', t);
    END IF;
  END LOOP;
END $$;

-- 2) subscription_summary: view ise security_invoker; tablo ise RLS + sahibi policy
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema='public' AND table_name='subscription_summary') THEN
    EXECUTE 'ALTER VIEW public.subscription_summary SET (security_invoker = true)';
  ELSIF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='subscription_summary') THEN
    EXECUTE 'ALTER TABLE public.subscription_summary ENABLE ROW LEVEL SECURITY';
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='subscription_summary' AND column_name='user_id') THEN
      EXECUTE 'DROP POLICY IF EXISTS own_subscription_summary ON public.subscription_summary';
      EXECUTE 'CREATE POLICY own_subscription_summary ON public.subscription_summary FOR ALL USING (auth.uid()=user_id) WITH CHECK (auth.uid()=user_id)';
    END IF;
  END IF;
END $$;

-- 3) DOĞRULAMA: public tablolarda RLS durumu (rowsecurity=false kalan var mı?)
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname='public'
ORDER BY rowsecurity, tablename;
