// 연간 정기 관리 항목 — 개발사 및 고객 담당 해야할 일
// checklist artifact(a1fc9e60)의 내용을 모두 포함

const DEV_BG = '#EFF6FF'; const DEV_COLOR = '#1D4ED8';
const USR_BG = '#F0FDF4'; const USR_COLOR = '#16A34A';
const WARN_BG = '#FFFBEB'; const WARN_COLOR = '#D97706';

const t = {
  h1: { fontSize: 22, fontWeight: 700, color: '#0F172A', marginBottom: 4 },
  sub: { fontSize: 13, color: '#64748B', marginBottom: 24 },
  legend: {
    display: 'flex', gap: 12, flexWrap: 'wrap',
    marginBottom: 24, padding: '12px 16px',
    background: '#fff', border: '1px solid #E2E8F0',
    borderRadius: 8,
  },
  badge: (bg, color) => ({
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '3px 10px', borderRadius: 20,
    fontSize: 11.5, fontWeight: 600,
    background: bg, color,
  }),
  section: { marginBottom: 28 },
  sectionTitle: {
    fontSize: 13, fontWeight: 700, letterSpacing: '.05em',
    textTransform: 'uppercase', color: '#64748B',
    marginBottom: 10, paddingBottom: 6,
    borderBottom: '2px solid #E2E8F0',
  },
  table: {
    width: '100%', borderCollapse: 'collapse',
    background: '#fff', border: '1px solid #E2E8F0',
    borderRadius: 8, overflow: 'hidden', fontSize: 13,
  },
  th: {
    padding: '8px 12px', background: '#F8FAFC',
    textAlign: 'left', fontSize: 11.5, fontWeight: 700,
    color: '#64748B', borderBottom: '1px solid #E2E8F0',
    whiteSpace: 'nowrap',
  },
  td: { padding: '9px 12px', borderBottom: '1px solid #F1F5F9', verticalAlign: 'top' },
  who: (bg, color) => ({
    display: 'inline-block', padding: '1px 7px', borderRadius: 10,
    fontSize: 11, fontWeight: 700, background: bg, color,
    whiteSpace: 'nowrap',
  }),
  itemName: { fontWeight: 600, color: '#0F172A' },
  desc: { fontSize: 11.5, color: '#64748B', marginTop: 3, lineHeight: 1.5 },
  path: {
    display: 'inline-block', fontSize: 11.5, color: '#475569',
    background: '#F1F5F9', padding: '2px 7px',
    borderRadius: 4, marginTop: 3,
  },
  warn: {
    fontSize: 11.5, color: WARN_COLOR,
    background: WARN_BG, padding: '3px 7px',
    borderRadius: 4, marginTop: 3, display: 'inline-block',
  },
  values: {
    background: '#F8FAFC', border: '1px solid #E2E8F0',
    borderRadius: 4, padding: '6px 10px',
    fontSize: 11.5, fontFamily: 'monospace',
    lineHeight: 1.8, marginTop: 5,
    overflowX: 'auto', display: 'block',
  },
  ok: { fontSize: 11.5, color: '#16A34A', marginTop: 3 },
  infoBox: {
    marginBottom: 24, padding: '12px 16px',
    background: '#F8FAFC', border: '1px solid #E2E8F0',
    borderRadius: 8, fontSize: 12, color: '#475569', lineHeight: 1.7,
  },
}

function Who({ type }) {
  return type === 'dev'
    ? <span style={t.who(DEV_BG, DEV_COLOR)}>🛠 개발사</span>
    : <span style={t.who(USR_BG, USR_COLOR)}>👤 고객</span>
}

function Table({ rows }) {
  return (
    <table style={t.table}>
      <thead>
        <tr>
          <th style={{ ...t.th, width: 90 }}>시기</th>
          <th style={{ ...t.th, width: 80 }}>담당</th>
          <th style={{ ...t.th, width: 180 }}>항목</th>
          <th style={t.th}>내용 및 방법</th>
          <th style={{ ...t.th, width: 180 }}>경로 / 위치</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td style={t.td}><span style={{ fontWeight: 600, fontSize: 12 }}>{r.timing}</span></td>
            <td style={t.td}><Who type={r.who} /></td>
            <td style={t.td}><div style={t.itemName}>{r.item}</div></td>
            <td style={t.td}>
              <div>{r.detail}</div>
              {r.values && <div style={t.values}>{r.values}</div>}
              {r.warn  && <div style={t.warn}>⚠ {r.warn}</div>}
              {r.ok    && <div style={t.ok}>✓ {r.ok}</div>}
            </td>
            <td style={t.td}>
              {r.path && <div style={t.path}>{r.path}</div>}
              {r.src  && <div style={{ ...t.desc, marginTop: 4 }}>{r.src}</div>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const SECTIONS = [
  {
    title: 'A. 매년 1월 — 새 회계연도 개시',
    rows: [
      {
        timing: '매년 1월', who: 'dev', item: '건강·장기요양·고용보험 요율 신규 연도 추가',
        detail: '보건복지부·고용노동부 고시 확인 후 Admin Portal Seed 편집기 → [4대보험요율] 탭에서 신규 연도 행 추가. 씨드 동기화 시 자동 반영.',
        values: '2024: 건강 7.09%, 장기요양 12.95%, 고용 1.8%\n2025: 건강 7.09%, 장기요양 12.95%, 고용 1.8% (동결)\n2026: 건강 7.19%(각 3.595%), 장기요양 13.14%, 고용 1.8% ✓ 확정',
        warn: 'taxDeduction.js DEFAULT_RATES.year 및 요율값도 동기화 필요',
        path: 'Admin Portal → Seed 편집기 → 4대보험요율',
        src: 'insurance_rates 테이블',
      },
      {
        timing: '매년 1월', who: 'dev', item: '최저임금 신규 연도 추가',
        detail: '고용노동부 고시(전년도 8월 확정) 확인 후 Admin Portal Seed 편집기 → [최저임금] 탭에서 신규 적용시작일 행 추가. 씨드 동기화 시 자동 반영되며, 사용자 앱 로그인 시 최저시급 자동연동 대상 직원은 자동으로 급여정보가 갱신된다(개별 SQL 패치 불필요).',
        values: 'MINIMUM_WAGE_2024 = 9,860원\nMINIMUM_WAGE_2025 = 10,030원\nMINIMUM_WAGE_2026 = 10,320원',
        path: 'Admin Portal → Seed 편집기 → 최저임금',
        src: 'minimum_wage 테이블',
      },
      {
        timing: '매년 1월', who: 'user', item: '최저시급 적용 · 통상임금 재계산',
        detail: '개발사가 신규 연도 최저임금을 반영한 뒤, 시급제 직원 중 급여정보의 "최저시급" 체크가 켜진 직원은 시급이 자동으로 새 금액으로 갱신되는지 확인. 월급/연봉제 직원도 통상시급이 새 최저임금에 미달하지 않는지 확인 후 필요 시 급여정보를 다시 열어 저장(현재 일괄 재계산 기능 없음 — 직원별로 열어서 재저장해야 캐시된 통상임금이 갱신됨).',
        path: '채용정보 → 급여정보',
        src: 'salary_info.converted_monthly/converted_hourly (저장 시점 캐시)',
      },
      {
        timing: '매년 1월', who: 'dev', item: '공휴일 신규 연도 등록',
        detail: '시드 데이터에는 2026년까지만 공휴일 등록. 2027년 이후는 패치로 배포. 임시공휴일·선거일도 매년 확인 후 포함.',
        path: 'src/db/seeds/003_seed_holidays.sql',
        src: 'holidays 테이블 / HolidayManager 화면(조회)',
      },
    ],
  },
  {
    title: 'B. 매년 3월 (격년 개정 패턴) — 근로소득 간이세액표 확인',
    rows: [
      {
        timing: '매년 3월 (격년 개정 확인)', who: 'dev', item: '근로소득 간이세액표 개정 확인 및 업로드',
        detail: '최근 개정 이력을 보면 통상 격년으로 3월 1일 시행 개정판이 고시되는 패턴 — 매년 3월에 국세청 고시 변경 여부를 확인하고, 있으면 Admin Portal Seed 편집기 → [근로소득세액표] 탭에서 Excel 업로드. 시행일(apply_from) 기준 버전 관리.',
        values: '2024-01-01: 기존 세액표\n2026-03-01: 2026.02.27 개정, 자녀공제 조정 ✓ 업로드 완료',
        ok: '10,000,000원 초과 구간은 income_tax_excess_rate 테이블에서 동적 조회 (소스 수정 불필요)',
        path: 'Admin Portal → Seed 편집기 → 근로소득세액표',
        src: 'income_tax_table / income_tax_excess_rate 테이블',
      },
    ],
  },
  {
    title: 'C. 매년 4월 — 건강·고용보험 보수월액 정산',
    rows: [
      {
        timing: '매년 4월', who: 'user', item: '직원별 건강·고용보험 보수월액 업데이트',
        detail: '건강보험공단에서 전년도 보수총액 기준 보수월액 재산정 통보 → 직원별 업데이트 필요.\n조회: 사회보험통합징수포털(si4n.nhis.or.kr) → 고지내역조회 → 보험료산출내역조회 → 산출내역(개인별)',
        path: '채용정보 → 4대보험 탭 → 건강보험·고용보험 보수월액',
        src: 'welfare_insurance.health_base_amount / employ_base_amount (emp_id+apply_date별 이력 관리, employees 테이블 컬럼 아님 — 2026-08 4대보험 이력관리 재설계로 이관됨)',
      },
      {
        timing: '매년 4월', who: 'user', item: '건강·고용보험 연간 정산 처리',
        detail: '정산업무 → 건강·고용보험 정산 탭에서 연간 보수총액 기준 정산 처리. 정산 결과(환급/환수)를 귀속월 선택 후 급여에 반영.',
        path: '정산업무 → 건강·고용보험 정산',
      },
    ],
  },
  {
    title: 'D. 매년 7월 — 국민연금 기준소득월액 변경',
    rows: [
      {
        timing: '매년 7월', who: 'dev', item: '국민연금 기준소득월액 상한·하한 갱신',
        detail: '보건복지부 고시 확인 후 반기별 키 추가. insurance_rates의 pension_upper/lower_limit 및 반기 키 모두 갱신.',
        values: 'PENSION_UPPER_2023H2 = 5,900,000 (2023.07~2024.06)\nPENSION_UPPER_2024H2 = 6,170,000 (2024.07~2025.06)\nPENSION_UPPER_2025H2 = 6,370,000 (2025.07~2026.06)\nPENSION_UPPER_2026H2 = 6,590,000 (2026.07~) ✓ 확정\nPENSION_LOWER_2026H2 = 410,000 (2026.07~) ✓ 확정',
        path: 'Admin Portal → Seed 편집기 또는 패치 SQL',
        src: 'system_config.PENSION_UPPER_{년도}H2 / insurance_rates',
      },
      {
        timing: '매년 7월', who: 'user', item: '직원별 국민연금 기준소득월액 업데이트',
        detail: '국민연금EDI서비스에서 결정된 직원별 기준소득월액 확인 후 채용정보 → 4대보험 탭 업데이트.\n조회: 국민연금EDI서비스 → 결정내역 → 국민연금보험료 결정내역 → 가입자내역(탭)',
        path: '채용정보 → 4대보험 탭 → 국민연금 기준소득월액',
        src: 'welfare_insurance.pension_base_amount (emp_id+apply_date별 이력 관리, employees 테이블 컬럼 아님 — 2026-08 4대보험 이력관리 재설계로 이관됨)',
      },
    ],
  },
  {
    title: 'E. 연초 (1~2월) — 연말정산 및 연차 정산',
    rows: [
      {
        timing: '1~2월', who: 'user', item: '근로소득 연말정산 결과 입력',
        detail: '시스템 자체 자동계산 미지원. 국세청 홈택스 또는 세무사를 통해 확정세액 산출 후 정산업무 → 근로소득 정산 탭에서 환급/환수 금액만 입력 → 급여에 반영.',
        path: '정산업무 → 근로소득 정산',
      },
      {
        timing: '1~2월', who: 'user', item: '미사용 연월차 현금 정산',
        detail: '회사 방침에 따라 미사용 연차에 대해 수당 지급 처리.\n• 회계년도 기준 연차: 매년 12.31 만료 → 이듬해 1월 급여에서 일괄 정산 (1~2월 집중)\n• 입사일 기준 연차: 직원별 만료일이 다르므로 만료 익월 급여에 개별 반영',
        ok: '2026-12-18 확인 — 대상자·잔여일수·정산금액은 시스템이 자동 산출(leave:getSettlement). 고객은 목록 확인 후 확정 처리만 하면 됨(수기 계산 불필요)',
        path: '정산업무 → 연월차 정산',
      },
      {
        timing: '1~2월', who: 'user', item: '미사용 보상휴가 현금 정산',
        detail: '초과근무보상을 보상휴가로 설정한 직원에 대해 미사용 보상휴가를 현금으로 정산.\n대상: 채용정보 → 급여정보에서 초과근무보상 = 보상휴가로 설정된 직원.',
        ok: '2026-12-18 확인 — 대상자·정산금액은 시스템이 자동 산출(compLeave:getSettlementList). 고객은 목록 확인 후 확정 처리만 하면 됨(수기 계산 불필요)',
        path: '정산업무 → 보상휴가 정산',
      },
    ],
  },
  {
    title: 'F. 특수 케이스 — 근로자(법인대표 등)+개인사업자 겸업',
    rows: [
      {
        timing: '수시(비정기, 연 2회 이상 가능)', who: 'user', item: '보수월액 소급 변경 확인',
        detail: '법인 대표자 등 근로자 신분이면서 개인사업(사업소득)도 함께 있는 경우, 종합소득 확정자료가 공단에 반영되는 시차 때문에 4월 정기정산 외에 추가로(예: 9월) 보수월액이 소급 변경될 수 있고, 이미 끝난 정산까지 재계산되는 경우가 실제로 확인됨. 매월 건강보험 개인별 고지산출내역을 다운로드해 원본의 모든 컬럼을 빠짐없이 DB에 저장(일부만 추출 금지)하고, 전월과 달라지면 확인.',
        warn: '공단 화면이 귀속월/고지월을 구분하지 않고 "년월" 한 컬럼뿐이라, 자동 판별·반영 로직은 지금 단계에서 만들지 않고 전체 컬럼 저장까지만 함(지능화_자동화_로드맵_검토.md §7.1.1/§7.1.4)',
        path: '사회보험통합징수포털(si4n.nhis.or.kr) → 고지내역조회 → 보험료산출내역조회',
      },
      {
        timing: '매월(두루누리 대상 사업장만)', who: 'user', item: '두루누리 사회보험료 지원금 확인',
        detail: '두루누리 지원 대상 사업장은 고용보험(및 국민연금) 본인부담분이 지원금만큼 줄어든다. 급여계산 시 "지원금 공제 전/후" 금액을 혼동하면 과다공제될 수 있어, 매월 지원금내역을 다운로드해 원본의 모든 컬럼을 빠짐없이 DB에 저장한다.',
        path: '고용보험료 사이트(근로복지공단 계열) → 사회보험지원금 정보',
      },
    ],
  },
  {
    title: 'G. 법령 개정 시 — 소스코드 수정이 필요한 항목',
    rows: [
      {
        timing: '소득세법 시행규칙', who: 'dev', item: '간이세액표 고소득 구간 초과세율',
        detail: '10,000,000원 초과 구간은 income_tax_excess_rate 테이블에서 동적 조회 (Admin Portal Seed 편집기에서 수정, 소스 수정 불필요). DB 미연결 시에만 쓰이는 fallback 상수는 이름 있는 단일 상수(DEFAULT_RATES)가 아니라 함수별 기본 파라미터로 분산돼 있어, 법 개정 시 아래 각 위치를 개별 확인해야 함.',
        warn: '단일 상수 없음 — calcNationalPension/calcHealthInsurance/calcCareInsurance/calcEmployInsurance 등 함수별 기본값 + INCOME_TAX_TABLE_1 배열을 각각 확인·수정',
        src: 'income_tax_excess_rate 테이블 (주, 79-86행에서 조회) / src/lib/salary/taxDeduction.js:21-45(INCOME_TAX_TABLE_1), 122-129(calcHighIncomeTax BASE_TAX), 163-203(4대보험 기본 파라미터)',
      },
      {
        timing: '소득세법 제48조', who: 'dev', item: '퇴직소득세 공제·세율 구조',
        detail: '근속연수공제(INCOME_DEDUCTION), 환산급여공제(CONVERTED_DEDUCTION), 기본세율(BASIC_RATE) 구조 — 전부 calcRetireTaxPure() 내부의 DB 미연결 시 fallback 계단식 배열.\n법령 개정 시 소스코드 직접 수정 필요.',
        src: 'src/lib/payroll/retireCalc.js:390-452 (calcRetireTaxPure)',
      },
      {
        timing: '소득세법 시행령', who: 'dev', item: '식대·교통비 비과세 한도',
        detail: '200,000원/월 이 2개 파일 6곳에 중복 하드코딩. 법 개정 시 전부 수정 필요(IPC 핸들러 리팩토링으로 위치가 재배치됨, 2026-09 기준).',
        warn: '6곳 동시 수정 필요 — payrollCalc.js 2곳 + ipc/handlers/payroll.js 4곳',
        src: 'src/lib/salary/payrollCalc.js:27,44 / src/ipc/handlers/payroll.js:185,1206,1571,1604',
      },
      {
        timing: '근로기준법 제60조', who: 'dev', item: '법정 연차 발생 기준',
        detail: '1년 미만: 월 1일 / 1년 이상: 기본 15일 / 2년마다 +1일 / 상한 25일',
        src: 'src/lib/leave/annualLeaveCalc.js:65-70 (calcGrantDays)',
      },
      {
        timing: '근로기준법', who: 'dev', item: '월 소정근로시간 209시간',
        detail: '통상시급, 환산월급 계산의 기준. 주40h 기준 (40+8)×365/12/7 = 209. 이름 있는 단일 상수 파일이 없고 여러 파일에 매직넘버로 중복돼 있었으나, 2026-09-21부터 Admin Portal Seed 편집기 [최저임금] 탭의 "소정근로시간" 컬럼으로 연도별 관리하도록 전환 — 사용자 앱도 하드코딩 대신 이 값을 DB(system_config)에서 조회하도록 변경됨.',
        ok: 'DB 연결 시 seed 동기화된 값 사용, 미연결 시에만 209 fallback — 아래 각 파일의 fallback 상수만 법 개정 시 확인',
        src: 'Admin Portal → Seed 편집기 → 최저임금 (standard_monthly_hours 컬럼) / 사용자 앱: src/lib/salary/ordinaryWage.js, contractAllowanceConvert.js, ordinaryRecalc.js, src/lib/payroll/retireCalc.js (fallback 상수만)',
      },
      {
        timing: '퇴직급여법 제8조', who: 'dev', item: '법정퇴직금 계산식',
        detail: '평균임금 × 30 × 근속일수 / 365',
        src: 'src/lib/payroll/retireCalc.js:317-319 (calcSeverance)',
      },
      {
        timing: '고용보험법 시행령', who: 'dev', item: '출산·육아 고용보험 지원기준',
        detail: '신규 연도 데이터를 Admin Portal Seed 편집기 → [출산육아] 탭 또는 gov_leave_benefit_rates 테이블에 패치 SQL로 추가.',
        values: '출산휴가 EI 상한: 2,200,000원 (2026년)\n배우자출산휴가: 20일, 상한 1,684,210원 (2026년)\n육아휴직: 6개월 이내 2,500,000원, 7개월~ 1,600,000원',
        src: 'gov_leave_benefit_rates 테이블(CREATE TABLE은 6행, 시드 INSERT는 21행) / src/db/patches/v1.53.0.sql',
      },
    ],
  },
]

export default function ChecklistPage() {
  return (
    <div>
      <div style={t.h1}>연간 정기 관리 항목</div>
      <div style={t.sub}>개발사(운영자)와 고객(사용자)이 매년 또는 법령 개정 시 수행해야 하는 항목 목록 (2026.09 기준)</div>

      <div style={t.legend}>
        <span style={t.badge(DEV_BG, DEV_COLOR)}>🛠 개발사 (운영자)</span>
        <span style={t.badge(USR_BG, USR_COLOR)}>👤 고객 (사용자)</span>
        <span style={t.badge(WARN_BG, WARN_COLOR)}>⚠ 소스코드 수정 필요</span>
      </div>

      <div style={t.infoBox}>
        <b>ℹ️ "Seed 편집기"의 실제 동작 구조</b> — 아래 표에서 "Admin Portal Seed 편집기"로 안내하는
        항목(4대보험요율/최저임금/근로소득세액표/공휴일/출산육아 등)은 Seed 편집기가 <b>사용자 앱(smart-hr-plus)의
        로컬 DB를 직접 수정하는 게 아니라, 별도의 Supabase 시드 테이블</b>(insurance_rates/minimum_wage/
        income_tax_table 등, smart-hr-plus 로컬 DB와 동일한 이름이지만 별개의 원본 테이블)을 수정합니다.
        사용자 앱이 로그인 시 <code>seedSync.js</code>로 이 원본을 조회해 로컬 DB에 동기화해 오는 구조이므로,
        Seed 편집기에서 값을 고쳐도 <b>고객이 다시 로그인(또는 동기화)하기 전까지는 로컬에 반영되지 않습니다</b> —
        긴급 반영이 필요하면 별도로 안내가 필요합니다.
      </div>

      {SECTIONS.map((sec, i) => (
        <div key={i} style={t.section}>
          <div style={t.sectionTitle}>{sec.title}</div>
          <Table rows={sec.rows} />
        </div>
      ))}
    </div>
  )
}
