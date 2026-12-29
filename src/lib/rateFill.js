// 법정 기준값 조사 결과를 Seed 편집기 표에 채우는 규칙 — smart-hr-plus docs/법정기준값_시행시기별_자동조사_설계.md §6
// 화면·DB와 무관한 계산만 둔다. 저장은 하지 않는다(운영자가 Seed 편집기의 [저장]을 누른다).

export const GROUPS = [
  { table: 'insurance_rates', title: '보험요율', tab: '보험요율' },
  { table: 'gov_leave_benefit_rates', title: '출산육아급여', tab: '출산육아급여' },
  { table: 'minimum_wage', title: '최저임금', tab: '최저임금' },
  { table: 'holidays', title: '공휴일', tab: '공휴일' },
  { table: 'income_tax_table', title: '근로소득 간이세액표', tab: '근로소득세액표' },
]
export const tableOf = (key) => key.split('.')[0]
const colOf = (key) => key.split('.')[1]
const isNil = (v) => v === null || v === undefined

export const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
export const seasonLabel = (s) => `${s.slice(0, 4)}년 ${Number(s.slice(5))}월`

/** 표에 넣어도 되는 값(확정·정부 결정·직접 확인). 없으면 null */
export function usableValue(r) {
  if (r.state === 'check') return null
  if (!isNil(r.manual_value)) return r.manual_value
  return ['confirmed', 'decided'].includes(r.status) ? r.value : null
}

/** [표에 채우기] 가능 여부와 채울 내용. rows = 한 시행시기, 한 표의 항목들 */
export function buildFill(rows, today) {
  const { season } = rows[0]
  const table = tableOf(rows[0].item_key)
  const group = GROUPS.find((g) => g.table === table)
  // 세액표는 두 원본이 같다고 확인된 표를 통째로 채운다 — 내용은 편집기가 서버에서 읽는다
  if (table === 'income_tax_table') {
    const [r] = rows
    if (r.state === 'to_save') return { ok: true, fill: { season, table, tab: group.tab, message: r.message } }
    if (r.state === 'done') return { ok: false, reason: isNil(r.manual_value) ? '이미 저장된 값과 같습니다.' : '채울 새 값이 없습니다.' }
    return { ok: false, reason: r.message || '홈택스 엑셀과 별표 2가 같다고 확인되면 채울 수 있습니다.' }
  }
  const started = today >= `${season}-01`
  const open = rows.filter((r) => isNil(usableValue(r)))
  if (!started && open.length) return { ok: false, reason: `시행일 전에는 모든 항목의 값이 정해져야 채울 수 있습니다. 남은 항목: ${open.map((r) => r.label).join(', ')}` }

  // 출산육아급여는 1년에 한 행 — 저장된 행과 법령 값이 시행일 뒤에 달라졌으면 연중 개정일 수 있어 채우지 않는다
  const midYear = table === 'gov_leave_benefit_rates' && started
    ? rows.filter((r) => r.source === 'law' && !isNil(usableValue(r)) && isNil(r.manual_value) && !isNil(r.saved) && r.state === 'to_save') : []
  const use = rows.filter((r) => !isNil(usableValue(r)) && !midYear.includes(r))
  // 시행일이 지났는데 행이 아예 없으면 새 값이 없어도 직전 값으로 만들 수 있다
  const noRow = started && rows.every((r) => isNil(r.saved))
  if (!noRow && !use.some((r) => ['to_save', 'decided'].includes(r.state))) {
    if (midYear.length) return { ok: false, reason: `저장된 값과 다르지만 연중에 바뀐 값일 수 있어 자동으로 채우지 않습니다: ${midYear.map((r) => r.label).join(', ')}` }
    return { ok: false, reason: open.length ? '채울 새 값이 없습니다.' : '이미 저장된 값과 같습니다.' }
  }
  const noPrev = open.filter((r) => isNil(r.saved) && isNil(r.prev))
  if (noPrev.length) return { ok: false, reason: `직전 값이 없어 채울 수 없습니다: ${noPrev.map((r) => r.label).join(', ')}` }

  const fill = { season, table, tab: group.tab }
  if (table === 'holidays') return { ok: true, fill: { ...fill, list: usableValue(rows[0]).map((h) => (typeof h === 'string' ? { date: h, name: '' } : h)) } }
  return {
    ok: true,
    fill: {
      ...fill,
      values: Object.fromEntries(use.map((r) => [colOf(r.item_key), usableValue(r)])),
      prev: Object.fromEntries(open.map((r) => [colOf(r.item_key), r.prev])),
      prevLabels: open.map((r) => r.label),
      skipped: midYear.map((r) => r.label),
    },
  }
}

const same = (a, b) => !isNil(a) && !isNil(b) && Math.abs(Number(a) - Number(b)) < 1e-6
const ym = (v) => String(v || '').slice(0, 7)

/** 조사 값을 편집기 행에 합친다. 반환: { rows, changed, notes } 또는 { rows, changed: false, error } */
export function applyFill(fill, rows) {
  if (fill.table === 'holidays') return applyHolidays(fill, rows)
  const year = Number(fill.season.slice(0, 4))
  const notes = []
  if (fill.prevLabels.length) notes.push(`아직 확정되지 않아 직전 값을 쓴 항목: ${fill.prevLabels.join(', ')}`)
  if (fill.skipped.length) notes.push(`연중에 바뀐 값일 수 있어 채우지 않은 항목: ${fill.skipped.join(', ')}`)
  const fail = (error) => ({ rows, changed: false, error })

  let idx, base
  if (fill.table === 'insurance_rates') {
    const covers = (m) => (r) => ym(r.apply_from) <= m && (ym(r.apply_to) || '9999-12') >= m
    const first = fill.season.slice(5) < '07'
    idx = rows.findIndex(covers(fill.season))
    if (idx >= 0 && ym(rows[idx].apply_from) !== fill.season) {
      return fail(`${ym(rows[idx].apply_from)}부터 적용하는 행의 기간이 ${fill.season}과 겹쳐 채우지 않았습니다. 그 행의 적용종료를 먼저 고쳐 저장한 뒤 다시 [표에 채우기]를 누르세요.`)
    }
    if (idx < 0) {
      const half = first ? {} : rows.find(covers(`${year}-06`))   // 7~12월 행은 상반기 요율을 이어 쓴다
      if (!half) return fail(`${year}년 1~6월 행이 없어 7~12월 행을 만들 수 없습니다. 상반기 행을 먼저 저장하세요.`)
      const cols = ['pension_rate', 'health_rate', 'care_rate', 'employ_rate', 'pension_upper_limit', 'pension_lower_limit', 'health_upper_limit', 'health_lower_limit']
      base = { ...Object.fromEntries(cols.map((c) => [c, half[c] ?? 0])), year, apply_from: fill.season, apply_to: `${year}-${first ? '06' : '12'}`, memo: '' }
    }
  } else if (fill.table === 'gov_leave_benefit_rates') {
    idx = rows.findIndex((r) => Number(r.year) === year)
    base = { year, memo: '' }
  } else {
    const from = `${year}-01-01`
    idx = rows.findIndex((r) => String(r.effective_from).slice(0, 10) === from)
    const last = rows.filter((r) => String(r.effective_from).slice(0, 10) < from).sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1))[0]
    base = { effective_from: from, standard_monthly_hours: last?.standard_monthly_hours ?? 209, memo: '' }
  }

  if (idx < 0) return { rows: [{ id: null, ...base, ...fill.prev, ...fill.values, _dirty: true }, ...rows], changed: true, notes }
  // 이미 있는 행은 달라진 칸만 고친다(직전 값을 쓴 칸은 저장된 값 그대로)
  const patch = Object.fromEntries(Object.entries(fill.values).filter(([k, v]) => !same(rows[idx][k], v)))
  if (!Object.keys(patch).length) return { rows, changed: false, notes: ['이미 저장된 값과 같습니다.'] }
  return { rows: rows.map((r, i) => (i === idx ? { ...r, ...patch, _dirty: true } : r)), changed: true, notes }
}

function applyHolidays(fill, rows) {
  const year = Number(fill.season.slice(0, 4))
  const has = new Set(rows.map((r) => String(r.holiday_date).slice(0, 10)))
  const want = new Set(fill.list.map((h) => h.date))
  const add = fill.list.filter((h) => !has.has(h.date)).map((h) => ({
    id: null, year, holiday_date: h.date, holiday_name: h.name || '', holiday_type: h.type || 'NATIONAL', is_system_default: 0, _dirty: true,
  }))
  const extra = rows.filter((r) => !want.has(String(r.holiday_date).slice(0, 10))).map((r) => `${String(r.holiday_date).slice(0, 10)} ${r.holiday_name}`)
  const notes = [add.length ? `추가한 날짜 ${add.length}일: ${add.map((r) => r.holiday_date.slice(5)).join(', ')}` : '추가할 날짜가 없습니다.']
  if (extra.length) notes.push(`조사 결과에 없는 날짜(지우지 않음): ${extra.join(', ')}`)
  return { rows: [...rows, ...add].sort((a, b) => (a.holiday_date < b.holiday_date ? -1 : 1)), changed: !!add.length, notes }
}
