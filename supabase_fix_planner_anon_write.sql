-- ============================================================
-- Smart Planner+ 기준값 표 13개 — 로그인 없이 수정할 수 없게 변경
-- Supabase SQL Editor에서 전체를 한 번에 실행하세요. 여러 번 실행해도 안전합니다.
-- ============================================================
-- 배경(2026-12-29 점검): supabase_fix_rls_planner_tables.sql(2026-12-03)의 allow_all 정책 때문에
--   앱에 들어 있는 공개 키만으로 누구나 기준값을 바꾸거나 지울 수 있었다.
-- 변경 후: 읽기는 그대로(앱은 로그인 없이 읽음), 추가·수정·삭제는 어드민포탈에 로그인한 사용자만.
-- 저장된 데이터는 바뀌지 않는다.

BEGIN;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'planner_code_names', 'planner_edu_level_defaults', 'planner_pension_std_incm_mn', 'planner_pension_yr_revalue',
    'planner_protect_asset_threshold_defaults', 'planner_ratio_threshold_defaults', 'planner_ret_level_defaults',
    'planner_retire_preset_defaults', 'planner_rp_script_defaults', 'planner_savings_term_defaults',
    'planner_seed_sync_meta', 'planner_system_config', 'planner_wed_sex_defaults'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "public read" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "admin write" ON public.%I', t);
    EXECUTE format('CREATE POLICY "public read" ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY "admin write" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
    EXECUTE format('DROP POLICY IF EXISTS "allow_all" ON public.%I', t);
    -- 정책과 별개로 쓰기 권한 자체도 회수한다
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT ON public.%I TO anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;

COMMIT;

-- 확인: 13줄 모두 "읽기" = true, "로그인 없이 수정" = false, "로그인 후 수정" = true 여야 정상
SELECT c.relname AS "표",
  has_table_privilege('anon', c.oid, 'SELECT') AS "읽기",
  has_table_privilege('anon', c.oid, 'INSERT') OR has_table_privilege('anon', c.oid, 'UPDATE') OR has_table_privilege('anon', c.oid, 'DELETE')
    OR EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.cmd <> 'SELECT' AND ('anon' = ANY (p.roles) OR 'public' = ANY (p.roles))) AS "로그인 없이 수정",
  has_table_privilege('authenticated', c.oid, 'INSERT') AND has_table_privilege('authenticated', c.oid, 'UPDATE') AND has_table_privilege('authenticated', c.oid, 'DELETE') AS "로그인 후 수정"
FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relname LIKE 'planner\_%' ORDER BY 1;
