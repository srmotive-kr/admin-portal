-- ============================================================
-- Smart Planner+ planner_* 참조/시스템값 테이블 RLS 활성화
-- Supabase SQL Editor에서 실행하세요.
-- ============================================================
--
-- 배경: Supabase Security Advisor(Errors)가 아래 4개 테이블을 "RLS Disabled in Public"
-- 으로 지적함(2026-12-03, HR팀 공유):
--   planner_ratio_threshold_defaults / planner_savings_term_defaults /
--   planner_protect_asset_threshold_defaults / planner_rp_script_defaults
--
-- 확인 결과: 이 4개는 "앱(Electron, 02_conversion/src/lib/seed/seedSync.js)이 anon 키로
-- 직접 SELECT"하는 테이블이고, 동시에 admin-portal(PlannerSeedEditor.jsx)도 같은
-- anon/publishable 키로 직접 UPDATE/UPSERT한다 — service_role을 쓰는 서버 경로가 없다.
-- 그래서 단순히 "RLS 켜고 읽기전용 정책만 추가"하면 admin-portal의 쓰기가 전부 막힌다.
--
-- 그리고 이 4개와 완전히 동일한 노출(RLS 비활성 + anon/authenticated 전체 CRUD GRANT)이
-- 나머지 9개 planner_* 테이블(supabase_planner_reference_data.sql/
-- supabase_planner_seed_sync_meta.sql로 만들어진 것들)에도 똑같이 있다 — Advisor가 아직
-- 이 9개는 안 집었을 뿐, 노출 자체는 동일해서 이번에 한 번에 같이 정리한다(사용자 결정,
-- 2026-12-03).
--
-- 적용 방식: 기존 GRANT 문은 그대로 두고 RLS만 켠 뒤, 그 GRANT와 동일한 허용 범위를
-- 그대로 복제하는 permissive 정책(anon/authenticated에게 FOR ALL USING(true))을 추가한다
-- — 실제 동작(앱 읽기, admin-portal 쓰기)은 전과 100% 동일하게 유지되고, Advisor가 요구하는
-- "RLS 활성화" 요건만 만족시킨다. 각 테이블의 실제 쓰기 가능 여부는 기존 GRANT가 계속
-- 결정한다(예: planner_seed_sync_meta는 GRANT가 SELECT/UPDATE뿐이라 INSERT/DELETE는 이
-- 정책이 있어도 여전히 막힘 — GRANT와 RLS 정책의 교집합만 실제로 허용되기 때문).
--
-- 참고: 이 "anon 전체 CRUD" 모델 자체(admin-portal이 자체 로그인은 있어도 Supabase
-- 레벨에서는 인증 없이 anon 키 하나로 접근하는 구조)는 HR+ 쪽 테이블(seed_codes/
-- insurance_rates/income_tax_table/holidays, supabase_fix_permissions.sql)에도 동일하게
-- 쓰이고 있다 — 이번 수정 범위는 Smart Planner+의 planner_* 테이블로 한정한다(사용자 결정).

ALTER TABLE public.planner_code_names                     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_ret_level_defaults              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_pension_std_incm_mn             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_pension_yr_revalue              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_system_config                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_retire_preset_defaults          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_edu_level_defaults              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_wed_sex_defaults                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_seed_sync_meta                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_ratio_threshold_defaults        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_savings_term_defaults           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_protect_asset_threshold_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_rp_script_defaults              ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all" ON public.planner_code_names                     FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_ret_level_defaults              FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_pension_std_incm_mn             FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_pension_yr_revalue              FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_system_config                   FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_retire_preset_defaults          FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_edu_level_defaults              FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_wed_sex_defaults                FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_seed_sync_meta                  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_ratio_threshold_defaults        FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_savings_term_defaults           FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_protect_asset_threshold_defaults FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "allow_all" ON public.planner_rp_script_defaults              FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
