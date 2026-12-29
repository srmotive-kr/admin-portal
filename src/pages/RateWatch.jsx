import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { auditPortal, currentActor } from '../lib/opsAudit'
import { GROUPS, buildFill, kstToday, seasonLabel, tableOf, usableValue } from '../lib/rateFill'
import { styles } from './ScrapingFailures'

// 자동조회 관리 > 법정 기준값 수집 — smart-hr-plus docs/법정기준값_시행시기별_자동조사_설계.md §5-1 (2026-12-29)
// 조사 결과를 보여주고, 조사 실행·[직접 확인]·[표에 채우기]만 한다. 값을 고치고 저장하는 곳은 Seed 편집기 하나뿐이다.
// 상태는 서버 함수 rate_watch_state()가 판정한다(텔레그램 알림과 같은 기준).

const SOURCES = {
  law: '국가법령정보센터', mohw: '보건복지부 고시', moel: '고용노동부 고시',
  minwage: '최저임금위원회', holiday: '우주항공청 월력요항', taxtable: '홈택스 간이세액표',
}
// 조사 버튼에 보여줄 항목(시행 월 → 출처 → 항목). 서버 _shared/rateWatch.ts ITEMS와 같은 구성
const SURVEYS = {
  '01': {
    law: '국민연금·건강보험·장기요양·고용보험 요율, 배우자휴가 일수, 육아휴직 상한·하한·급여율',
    mohw: '건강보험 상한·하한, 연금 상한·하한',
    moel: '출산전후휴가 상한, 배우자휴가 상한',
    minwage: '최저임금',
    holiday: '공휴일',
  },
  '03': { taxtable: '근로소득 간이세액표 파일' },
  '07': { mohw: '연금 상한·하한' },
}
const STATES = {
  check: ['확인 필요', '#FEE2E2', '#B91C1C'], read_fail: ['읽기 실패', '#FEE2E2', '#B91C1C'],
  to_save: ['저장 대기', '#DBEAFE', '#1D4ED8'], to_verify: ['저장됨, 원본 대조 필요', '#FEF3C7', '#B45309'],
  decided: ['정부 결정됨, 저장 안 됨', '#DBEAFE', '#1D4ED8'], decided_saved: ['정부 결정됨, 저장됨', '#DCFCE7', '#15803D'],
  using_prev: ['직전 값 사용 중', '#FEF3C7', '#B45309'], pending: ['정부 발표 없음', '#F1F5F9', '#475569'],
  not_surveyed: ['조사 전', '#F1F5F9', '#64748B'], done: ['완료', '#DCFCE7', '#15803D'],
}
const FIRST_SEASON = '2027-01'
const ACTIVE = ['queued', 'claimed', 'waiting_login', 'running']
const OFFLINE_MS = 2 * 60_000

const isNil = (v) => v === null || v === undefined
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—')
const listOf = (v) => (Array.isArray(v) ? v.map((h) => (typeof h === 'string' ? { date: h } : h)) : [])
function fmtValue(kind, v) {
  if (isNil(v)) return '—'
  if (kind === 'rate') return `${Math.round(Number(v) * 1e6) / 1e4}%`
  if (kind === 'won') return `${Number(v).toLocaleString('ko-KR')}원`
  if (kind === 'days') return `${v}일`
  if (kind === 'list') return `${listOf(v).length}일`
  return Array.isArray(v) ? `파일 ${v.length}개` : String(v)
}

/** 등록된 시기와, 미리 조사할 수 있는 다음 두 시기 */
function seasonOptions(rows) {
  const known = [...new Set(rows.map((r) => r.season))].sort()
  const last = known[known.length - 1] || ''
  const y0 = Number(FIRST_SEASON.slice(0, 4))
  const all = []
  for (let y = y0; y <= Math.max(y0, Number(last.slice(0, 4)) || y0) + 1; y++) for (const m of ['01', '03', '07']) all.push(`${y}-${m}`)
  return [...known, ...all.filter((s) => s >= FIRST_SEASON && s > last).slice(0, 2)]
}

export default function RateWatch() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [season, setSeason] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [job, setJob] = useState(null)
  const [online, setOnline] = useState(null)
  const [busy, setBusy] = useState(false)
  const [pressed, setPressed] = useState(null)
  const [open, setOpen] = useState(null)
  const [manual, setManual] = useState(null)

  async function load() {
    const [state, last, agent] = await Promise.all([
      supabase.rpc('rate_watch_state'),
      supabase.from('ops_jobs').select('id, status, params, created_at, finished_at, report').eq('kind', 'rate_survey').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('ops_agent_status').select('last_seen_at').order('last_seen_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (state.error) setError(`조회 실패: ${state.error.message}`)
    else { setError(''); setRows(state.data || []) }
    setJob(last.data || null)
    setOnline(!!agent.data && Date.now() - new Date(agent.data.last_seen_at).getTime() < OFFLINE_MS)
    setLoaded(true)
  }
  const running = !!job && ACTIVE.includes(job.status)
  useEffect(() => { load(); const t = setInterval(load, running ? 5_000 : 30_000); return () => clearInterval(t) }, [running])

  const seasons = seasonOptions(rows)
  // 처음에는 완료되지 않은 항목이 있는 가장 이른 시기를 연다
  const firstOpen = rows.find((r) => !['done', 'decided_saved'].includes(r.state))?.season
  const current = season || firstOpen || seasons[Math.max(0, seasons.length - 3)]
  const mine = rows.filter((r) => r.season === current)
  const surveys = SURVEYS[current.slice(5)] || {}
  const keys = Object.keys(surveys)
  // 누른 버튼(등록 중 → 진행 중 → 마지막으로 조사한 것)을 표시한다. ''은 전체 조사
  const jobKey = job?.params?.season === current ? (job.params.sources?.length === 1 ? job.params.sources[0] : keys.length === 1 ? keys[0] : '') : null
  const activeKey = pressed ?? jobKey
  const counts = Object.entries(STATES).map(([k, v]) => [k, v, mine.filter((r) => r.state === k).length]).filter(([, , n]) => n)
  const today = kstToday()

  async function survey(list) {
    const what = `${seasonLabel(current)} 시행분 ${list.length ? list.map((k) => SOURCES[k]).join(', ') : '전체'}`
    setBusy(true)
    setPressed(list[0] ?? '')
    try {
      const { data: dup, error: de } = await supabase.from('ops_jobs').select('id').eq('kind', 'rate_survey').in('status', ACTIVE).limit(1).maybeSingle()
      if (de) throw new Error(de.message)
      if (dup) { alert('이미 진행 중인 조사가 있습니다. 끝난 뒤 다시 눌러 주세요.'); await load(); return }
      const actor = await currentActor()
      const params = { season: current, sources: list }
      const { data, error: e } = await supabase.from('ops_jobs').insert({ kind: 'rate_survey', site_keys: [], params, source: 'portal', requested_by: actor }).select('id').single()
      if (e) throw new Error(e.message)
      await auditPortal('rate_survey', { job_id: data.id, ...params }, 'queued', actor)
      await load()
      if (!online) alert(`${what} 조사를 등록했습니다.\n개발 PC가 오프라인입니다 — PC가 켜지면 실행됩니다.`)
    } catch (e) { alert(`조사를 시작하지 못했습니다.\n${e.message}`) } finally { setBusy(false); setPressed(null) }
  }

  async function saveManual(r, patch) {
    const actor = await currentActor()
    const clear = patch === null
    const body = clear
      ? { manual_value: null, manual_note: null, manual_url: null, manual_by: null, manual_at: null }
      : { ...patch, manual_by: actor, manual_at: new Date().toISOString() }
    const { data, error: e } = await supabase.from('rate_watch_items').update(body).eq('season', r.season).eq('item_key', r.item_key).select('item_key')
    if (e || !data?.length) { alert(`저장하지 못했습니다.\n${e?.message || '해당 항목을 찾지 못했습니다.'}`); return }
    await auditPortal(clear ? 'rate_manual_clear' : 'rate_manual', { season: r.season, item_key: r.item_key, ...(clear ? {} : { value: r.kind === 'list' ? `${patch.manual_value.length}일` : patch.manual_value, note: patch.manual_note }) }, 'ok', actor)
    setManual(null)
    load()
  }

  return (
    <div style={{ contain: 'inline-size' }}>
      {error && <div style={styles.errorBox}>{error}</div>}
      <div style={{ ...styles.card, padding: 18, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <select id="rate-season" style={styles.select} value={current} onChange={(e) => { setSeason(e.target.value); setOpen(null) }}>
            {seasons.map((s) => <option key={s} value={s}>{seasonLabel(s)} 시행분</option>)}
          </select>
          {counts.map(([k, [label, bg, fg], n]) => <span key={k} style={{ ...styles.badge, background: bg, color: fg }}>{label} {n}</span>)}
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-700)', margin: '16px 0 8px' }}>지금 조사하기</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
          {[...(keys.length > 1 ? [['', '전체 조사', '아래 항목 모두']] : []), ...keys.map((k) => [k, SOURCES[k], surveys[k]])].map(([k, name, what]) => {
            const on = activeKey === k
            const working = on && (busy || running)
            return (
              <button key={k} aria-pressed={on} disabled={busy || running || !loaded} onClick={() => survey(k ? [k] : [])}
                style={{ ...surveyBtn, ...(on ? { border: '1.5px solid var(--blue-700)', background: 'var(--blue-50)' } : {}), ...((busy || running) && !on ? { opacity: 0.45 } : {}), cursor: busy || running ? 'default' : 'pointer' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: on ? 'var(--blue-700)' : 'var(--gray-800)' }}>{name}{working ? ' — 조사 중…' : ''}</span>
                <span style={{ fontSize: 12, color: 'var(--gray-500)', lineHeight: 1.5 }}>{what}</span>
              </button>
            )
          })}
        </div>
        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 12, lineHeight: 1.6 }}>
          {running
            ? <strong style={{ color: 'var(--blue-700)' }}>{jobText(job)} {job.status === 'queued' ? (online ? '조사 대기 중 — 개발 PC가 곧 시작합니다.' : '조사 대기 중 — 개발 PC가 오프라인입니다. PC가 켜지면 실행됩니다.') : '조사 중입니다. 끝나면 이 화면이 바뀌고 텔레그램으로도 알립니다.'}</strong>
            : job && <span>최근 수동 조사: {fmtTime(job.created_at)} {jobText(job)} — {job.status === 'done' ? '완료' : job.status === 'cancelled' ? '취소' : <span style={{ color: 'var(--red-500)' }}>실패{job.report ? ` (${job.report.split('\n').pop()})` : ''}</span>}</span>}
          <div>평일 오전 8시 30분에 남은 항목을 자동으로 조사합니다. 조사해도 저장된 값은 바뀌지 않습니다.</div>
        </div>
      </div>

      {!loaded ? <div style={styles.empty}>불러오는 중…</div> : !mine.length ? (
        <div style={{ ...styles.card, ...styles.empty }}>아직 조사하지 않았습니다. 위 버튼을 누르면 지금 조사할 수 있습니다.</div>
      ) : GROUPS.map((g) => {
        const list = mine.filter((r) => tableOf(r.item_key) === g.table)
        if (!list.length) return null
        const f = buildFill(list, today)
        return (
          <div key={g.table} style={{ ...styles.card, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px' }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-800)', flexShrink: 0 }}>{g.title}</span>
              <span style={{ fontSize: 12, color: 'var(--gray-500)', marginLeft: 'auto', textAlign: 'right' }}>{f.ok ? (f.fill.prevLabels?.length ? `아직 확정되지 않아 직전 값으로 채울 항목: ${f.fill.prevLabels.join(', ')}` : '') : f.reason}</span>
              {g.tab && <button style={{ ...styles.searchBtn, flexShrink: 0, ...(f.ok ? {} : { opacity: 0.4, cursor: 'not-allowed' }) }} disabled={!f.ok} onClick={() => navigate('/seed', { state: { fill: f.fill } })}>표에 채우기</button>}
            </div>
            <div style={styles.tableHead}>
              <span style={col.item}>항목</span><span style={col.state}>상태</span><span style={col.val}>현재 값</span><span style={col.val}>새 값</span><span style={col.val}>저장된 값</span>
              <span style={col.src}>출처</span><span style={col.at}>확인 시각</span><span style={col.act} />
            </div>
            {list.map((r) => <Item key={r.item_key} r={r} today={today} open={open === r.item_key} onToggle={() => setOpen(open === r.item_key ? null : r.item_key)} onManual={() => setManual(r)} />)}
          </div>
        )
      })}
      {manual && <ManualDialog key={`${manual.season}${manual.item_key}`} r={manual} onClose={() => setManual(null)} onSave={(p) => saveManual(manual, p)} />}
    </div>
  )
}

const surveyBtn = { display: 'flex', flexDirection: 'column', gap: 3, justifyContent: 'flex-start', textAlign: 'left', padding: '10px 14px', background: 'white', border: '1.5px solid var(--gray-200)', borderRadius: 9, fontFamily: 'inherit' }

function jobText(job) {
  const list = job.params?.sources || []
  return `${job.params?.season ? `${seasonLabel(job.params.season)} 시행분` : ''} ${list.length ? list.map((k) => SOURCES[k] || k).join(', ') : '전체'}`.trim()
}

const cell = (w, extra) => ({ flex: `0 1 ${w}px`, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...extra })
const num = { textAlign: 'right', fontVariantNumeric: 'tabular-nums' }
const col = {
  item: cell(170), state: cell(150), val: cell(100, num), src: cell(0, { flex: '1 1 0' }), at: cell(96),
  act: cell(76, { flexShrink: 0, textAlign: 'right', overflow: 'visible' }),
}

function Item({ r, today, open, onToggle, onManual }) {
  const [label, bg, fg] = STATES[r.state] || [r.state, '#F1F5F9', '#475569']
  const value = usableValue(r)
  const now = isNil(r.prev) ? r.current : r.prev
  const changed = !isNil(value) && !isNil(now) && ['rate', 'won', 'days'].includes(r.kind) && Math.abs(value - now) > 1e-6
  const canManual = !isNil(r.manual_value) || ['check', 'read_fail', 'pending', 'not_surveyed', 'using_prev', 'to_verify'].includes(r.state) || (r.kind === 'file' && r.state !== 'done')
  return (
    <Fragment>
      <div style={{ ...styles.tableRow, cursor: 'pointer', background: open ? 'var(--gray-50)' : undefined }} onClick={onToggle}>
        <span style={{ ...col.item, fontWeight: 600 }} title={r.label}>{r.label}</span>
        <span style={col.state}><span style={{ ...styles.badge, background: bg, color: fg }}>{label}</span></span>
        <span style={col.val}>{fmtValue(r.kind, now)}</span>
        <span style={{ ...col.val, fontWeight: changed ? 700 : 400, color: changed ? 'var(--blue-700)' : undefined }}>{fmtValue(r.kind, value)}</span>
        <span style={col.val}>{r.kind === 'file' ? (r.saved || '—') : fmtValue(r.kind, r.saved)}</span>
        <span style={{ ...col.src, color: 'var(--gray-600)' }} title={r.title || ''}>
          {r.url ? <a href={r.url} target="_blank" rel="noreferrer" style={{ color: 'var(--blue-700)' }} onClick={(e) => e.stopPropagation()}>{r.title || SOURCES[r.source]}</a> : SOURCES[r.source] || r.source}
        </span>
        <span style={col.at}>{fmtTime(r.checked_at)}</span>
        <span style={col.act}>{canManual && <button style={styles.pageBtn} onClick={(e) => { e.stopPropagation(); onManual() }}>직접 확인</button>}</span>
      </div>
      {open && <Detail r={r} today={today} />}
    </Fragment>
  )
}

function Detail({ r, today }) {
  const line = (k, v) => v && <div><span style={{ color: 'var(--gray-500)' }}>{k} </span>{v}</div>
  const period = [r.apply_from, r.apply_to].filter(Boolean).join(' ~ ')
  const saved = new Set(listOf(r.saved).map((h) => h.date))
  const found = listOf(r.manual_value ?? r.value)
  const extra = [...saved].filter((d) => !found.some((h) => h.date === d))
  return (
    <div style={styles.detail}>
      {line('조사 출처', SOURCES[r.source])}
      {line('적용 기간', period)}
      {line('내용', r.message)}
      {r.state === 'using_prev' && line('안내', '시행일이 지나 직전 값으로 저장돼 있습니다. 새 값이 확정되면 다시 알립니다.')}
      {r.last_error && line('이번 재확인', `못 읽음, 값은 유지 — ${r.last_error}`)}
      {r.status === 'decided' && today < `${r.season}-01` && line('안내', '정부가 의결한 값입니다. 시행일 이후 법령과 한 번 더 대조합니다.')}
      {r.kind === 'file' && Array.isArray(r.value) && line('내려받은 파일(개발 PC)', r.value.join(' / '))}
      {r.kind === 'list' && !!found.length && (
        <div style={{ lineHeight: 1.8 }}>
          <span style={{ color: 'var(--gray-500)' }}>날짜 </span>
          {found.map((h, i) => <span key={h.date} style={saved.has(h.date) ? undefined : { color: 'var(--red-500)', fontWeight: 700 }}>{i ? ', ' : ''}{h.date.slice(5)}{h.name ? ` ${h.name}` : ''}{saved.has(h.date) ? '' : '(저장 안 됨)'}</span>)}
          {!!extra.length && <div><span style={{ color: 'var(--gray-500)' }}>저장돼 있지만 조사 결과에 없는 날짜 </span>{extra.join(', ')}</div>}
        </div>
      )}
      {!isNil(r.manual_value) && line('직접 확인', <>{r.kind === 'file' ? String(r.manual_value) : fmtValue(r.kind, r.manual_value)} — {r.manual_note}{r.manual_url && <> (<a href={r.manual_url} target="_blank" rel="noreferrer" style={{ color: 'var(--blue-700)' }}>출처</a>)</>} · {r.manual_by} · {fmtTime(r.manual_at)}</>)}
      {!r.message && !period && isNil(r.manual_value) && r.state === 'not_surveyed' && <div>아직 조사하지 않았습니다.</div>}
    </div>
  )
}

// ── [직접 확인] — 값과 출처를 적으면 확정으로 처리된다(설계 §3) ──
function initialText(r) {
  const v = r.manual_value ?? null
  if (r.kind === 'file') return v === null ? '변경 없음' : String(v)
  if (v === null) return ''
  if (r.kind === 'rate') return String(Math.round(v * 1e6) / 1e4)
  if (r.kind === 'list') return listOf(v).map((h) => `${h.date} ${h.name || ''}`.trim()).join('\n')
  return Number(v).toLocaleString('ko-KR')
}
function parseValue(kind, text) {
  const t = text.trim()
  if (!t) return { error: '값을 적어 주세요.' }
  if (kind === 'file') return { value: t }
  if (kind === 'list') {
    const out = []
    for (const l of t.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const m = l.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/)
      const d = m && new Date(`${m[1]}T00:00:00Z`)
      if (!m || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1]) return { error: `날짜를 읽을 수 없습니다: ${l}\n한 줄에 하나씩 "2027-01-01 신정"처럼 적어 주세요.` }
      out.push({ date: m[1], name: m[2], type: /^대체공휴일/.test(m[2]) ? 'SUBSTITUTE' : 'NATIONAL' })
    }
    return { value: out.sort((a, b) => (a.date < b.date ? -1 : 1)) }
  }
  const s = t.replace(/[,%원일\s]/g, '')
  const n = Number(s)
  if (!/^\d+(\.\d+)?$/.test(s) || !(n > 0)) return { error: '숫자로 적어 주세요.' }
  if (kind === 'rate') return n > 100 ? { error: '요율은 100% 이하로 적어 주세요.' } : { value: Math.round(n * 1e4) / 1e6 }
  return Number.isInteger(n) ? { value: n } : { error: '소수점 없이 적어 주세요.' }
}

function ManualDialog({ r, onClose, onSave }) {
  const [text, setText] = useState(() => initialText(r))
  const [note, setNote] = useState(r.manual_note || '')
  const [url, setUrl] = useState(r.manual_url || '')
  const [saving, setSaving] = useState(false)
  const unit = { rate: '%', won: '원', days: '일' }[r.kind]
  const hint = {
    list: '한 줄에 하나씩 날짜와 이름을 적습니다. 예: 2027-01-01 신정',
    file: '올해 세액표가 바뀌지 않았으면 "변경 없음"을 그대로 두고, 바뀌었으면 원본과 대조한 결과를 적습니다.',
  }[r.kind] || (r.item_key.endsWith('.care_rate') ? '소득 대비 요율이 아니라 건강보험료 대비 비율로 적습니다. 예: 13.90' : null)

  async function submit() {
    const p = parseValue(r.kind, text)
    if (p.error) return alert(p.error)
    if (!note.trim()) return alert('확인한 출처를 적어 주세요. 예: 보건복지부고시 제2026-280호')
    if (url.trim() && !/^https?:\/\//.test(url.trim())) return alert('출처 주소는 http로 시작하는 주소로 적어 주세요.')
    setSaving(true)
    await onSave({ manual_value: p.value, manual_note: note.trim(), manual_url: url.trim() || null })
    setSaving(false)
  }
  async function clear() {
    if (!confirm('직접 확인한 값을 지우고 자동 조사 결과로 되돌립니다. 계속할까요?')) return
    setSaving(true)
    await onSave(null)
    setSaving(false)
  }

  const input = { ...styles.smallInput, width: '100%' }
  return (
    <div style={dlg.overlay}>
      <div style={dlg.box} role="dialog" aria-label="직접 확인">
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>직접 확인 — {r.label}</div>
        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 14, lineHeight: 1.6 }}>
          공식 원문에서 확인한 값만 적습니다. 여기 적은 값은 확정으로 처리되고, 고객에게 반영하려면 Seed 편집기에서 저장해야 합니다.
        </div>
        <label style={dlg.label}>{r.kind === 'file' ? '확인 결과' : `${seasonLabel(r.season)} 시행 값${unit ? `(${unit})` : ''}`}
          {r.kind === 'list'
            ? <textarea id="rate-manual-value" style={{ ...input, height: 180, resize: 'vertical' }} value={text} onChange={(e) => setText(e.target.value)} />
            : <input id="rate-manual-value" style={input} inputMode={r.kind === 'file' ? 'text' : 'decimal'} value={text} onChange={(e) => setText(e.target.value)} />}
        </label>
        {hint && <div style={dlg.hint}>{hint}</div>}
        <label style={dlg.label}>출처<input id="rate-manual-note" style={input} placeholder="예: 보건복지부고시 제2026-280호" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <label style={dlg.label}>출처 주소(선택)<input id="rate-manual-url" style={input} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 6 }}>
          {!isNil(r.manual_value) && <button style={{ ...styles.dangerBtn, marginLeft: 0, marginRight: 'auto' }} disabled={saving} onClick={clear}>직접 확인 취소</button>}
          <button style={styles.ghostBtn} disabled={saving} onClick={onClose}>닫기</button>
          <button style={styles.searchBtn} disabled={saving} onClick={submit}>확정</button>
        </div>
      </div>
    </div>
  )
}

const dlg = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(15,20,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  box: { background: 'white', borderRadius: 14, padding: 24, width: 460, maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 8px 32px rgba(0,0,0,.18)' },
  label: { display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 12 },
  hint: { fontSize: 12, color: 'var(--gray-500)', margin: '-6px 0 12px', lineHeight: 1.6 },
}
