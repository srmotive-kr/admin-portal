-- planner_ratio_threshold_defaults 스키마를 사용자 앱의 "재무적정성" 개편
-- (02_conversion/src/db/patches/v0.39.0.sql, v0.40.0.sql)에 맞춰 재설계
-- (Supabase SQL Editor에서 실행하세요)
--
-- 배경: 2026-12-02 사용자 앱 쪽 ratio_threshold_defaults가 5개 비율(부채부담/긴급자금
-- 준비율/월평균저축율/부채관리안정성/위험대비안정성)에서 6개 비율(부채부담/유동성/
-- 위험대비안정성/주거비부담/고정비부담/고금리부채비중)로 재설계됐다 — 긴급자금준비율/
-- 월평균저축율/부채관리안정성 3개는 생애주기별 표(life_stage_ratio_defaults, 이
-- admin-portal엔 아직 미연동)로 옮겨가고, 유동성비율/주거비부담비율/고정비부담비율/
-- 고금리부채비중 4개가 새로 추가됐다. 이 원격 테이블은 그 개편 전 구 스키마 그대로
-- 남아있어서 seedSync.js가 "has no column named emrg_prep_rt_upper_bnd" 오류로
-- 동기화에 실패하던 중이었다(2026-12-03 실사용 중 발견).
--
-- ALTER(DROP+CREATE 아님)로 처리 — 이 테이블엔 이미 RLS가 켜져 있고(2026-12-03,
-- supabase_fix_rls_planner_tables.sql) DROP TABLE을 하면 그 RLS 설정/정책이 테이블과
-- 함께 사라져 다시 설정해야 한다. ALTER TABLE은 그 설정을 그대로 유지한다.
--
-- loan_ast_rt_*/risk_mgr_rt_*는 이름·의미가 그대로라 안 건드린다(실제로 현재 원격값도
-- 40/60, 8/11로 로컬 기본값과 이미 일치함).

ALTER TABLE public.planner_ratio_threshold_defaults
  DROP COLUMN IF EXISTS emrg_prep_rt_upper_bnd,
  DROP COLUMN IF EXISTS emrg_prep_rt_lower_bnd,
  DROP COLUMN IF EXISTS avg_sav_rt_upper_bnd,
  DROP COLUMN IF EXISTS avg_sav_rt_lower_bnd,
  DROP COLUMN IF EXISTS loan_mgr_rt_lower_bnd,
  DROP COLUMN IF EXISTS loan_mgr_rt_upper_bnd,
  ADD COLUMN IF NOT EXISTS liquid_rt_lower_bnd        NUMERIC,  -- 유동성비율 하한(%, 유동성자산/총자산)
  ADD COLUMN IF NOT EXISTS liquid_rt_upper_bnd        NUMERIC,  -- 유동성비율 상한(%)
  ADD COLUMN IF NOT EXISTS housing_rt_lower_bnd       NUMERIC,  -- 주거비부담비율 하한(%, 주거비/월수입)
  ADD COLUMN IF NOT EXISTS housing_rt_upper_bnd       NUMERIC,  -- 주거비부담비율 상한(%)
  ADD COLUMN IF NOT EXISTS fixed_xpns_rt_lower_bnd    NUMERIC,  -- 고정비부담비율 하한(%, 고정지출/월수입)
  ADD COLUMN IF NOT EXISTS fixed_xpns_rt_upper_bnd    NUMERIC,  -- 고정비부담비율 상한(%)
  ADD COLUMN IF NOT EXISTS high_int_loan_rt_lower_bnd NUMERIC,  -- 고금리부채비중 하한(%, 해당대출잔액/총부채)
  ADD COLUMN IF NOT EXISTS high_int_loan_rt_upper_bnd NUMERIC,  -- 고금리부채비중 상한(%)
  ADD COLUMN IF NOT EXISTS high_int_loan_rate_cutoff  NUMERIC;  -- 고금리 기준금리(연 %)

-- 로컬 기본값(v0.39.0.sql/v0.40.0.sql 시드값)과 동일하게 채워, admin-portal과 사용자 앱이
-- 처음부터 일치한 상태로 시작하게 한다. loan_ast_rt_*/risk_mgr_rt_*는 이미 같은 값이라
-- 덮어써도 변화 없음.
UPDATE public.planner_ratio_threshold_defaults SET
  loan_ast_rt_lower_bnd = 40, loan_ast_rt_upper_bnd = 60,
  risk_mgr_rt_lower_bnd = 8,  risk_mgr_rt_upper_bnd = 11,
  liquid_rt_lower_bnd = 10,   liquid_rt_upper_bnd = 20,
  housing_rt_lower_bnd = 25,  housing_rt_upper_bnd = 30,
  fixed_xpns_rt_lower_bnd = 50, fixed_xpns_rt_upper_bnd = 60,
  high_int_loan_rt_lower_bnd = 20, high_int_loan_rt_upper_bnd = 40,
  high_int_loan_rate_cutoff = 7
WHERE id = 1;
