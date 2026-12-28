import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// 자동조회 실패 현황 — Smart HR+ 전용(smart-hr-plus docs/지능화_자동화_로드맵_검토.md §7.8.7, 2026-12-28)
// 앱이 report-scraping-failure 함수로 보낸 실패 리포트(개인정보 없음)를 사이트·원인·설정 버전별로 본다.
// 1년 지난 리포트는 서버가 매일 자동 삭제(pg_cron), 여기서는 기간+항목 필터로 수동 삭제도 가능(결정 8).

export const SITE_LABELS = {
  si4n_health: '건강보험(사회보험통합징수포털)',
  comwel_employ: '고용보험(근로복지공단)',
  edi_nps_pension: '국민연금(EDI)',
}
const HANDLING_LABELS = { report_alert: '사이트 변경 의심', report_stats: '통계(고객·데이터 사유)' }
const FETCH_LIMIT = 2000
const PAGE = 30

function fmt(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function HandlingBadge({ handling, isFailure }) {
  if (!isFailure) return <span style={{ ...styles.badge, background: '#EFF6FF', color: '#1D4ED8' }}>양식 변경 알림</span>
  const alert = handling === 'report_alert'
  return <span style={{ ...styles.badge, background: alert ? 'var(--red-100)' : 'var(--gray-100)', color: alert ? 'var(--red-500)' : 'var(--gray-600)' }}>{HANDLING_LABELS[handling] || handling}</span>
}

const EMPTY_FILTER = { dateFrom: '', dateTo: '', site: '', handling: '', code: '', license: '', appVersion: '', configVersion: '' }

export default function ScrapingFailures() {
  const [filter, setFilter] = useState(EMPTY_FILTER)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(0)
  const [summary, setSummary] = useState([])
  const [expanded, setExpanded] = useState(null)

  function applyFilters(q, f) {
    if (f.dateFrom) q = q.gte('received_at', `${f.dateFrom}T00:00:00+09:00`)
    if (f.dateTo) q = q.lte('received_at', `${f.dateTo}T23:59:59+09:00`)
    if (f.site) q = q.eq('site_key', f.site)
    if (f.handling === 'format_changed') q = q.eq('is_failure', false)
    else if (f.handling) q = q.eq('handling', f.handling).eq('is_failure', true)
    if (f.code) q = q.ilike('error_code', `%${f.code}%`)
    if (f.license) q = q.ilike('license_key', `%${f.license}%`)
    if (f.appVersion) q = q.eq('app_version', f.appVersion)
    if (f.configVersion) q = q.eq('config_version', f.configVersion)
    return q
  }

  async function load(f = filter) {
    setLoading(true)
    setError('')
    let q = supabase.from('scraping_failure_reports').select('*', { count: 'exact' })
    q = applyFilters(q, f).order('received_at', { ascending: false }).limit(FETCH_LIMIT)
    const { data, count, error: e } = await q
    if (e) setError(`조회 실패: ${e.message}`)
    setRows(data || [])
    setTotal(count || 0)
    setPage(0)
    setLoading(false)
  }

  async function loadSummary() {
    const since = new Date(Date.now() - 7 * 86400000).toISOString()
    const { data } = await supabase.from('scraping_failure_reports')
      .select('site_key, license_key, handling, is_failure').gte('received_at', since).limit(5000)
    const bySite = {}
    for (const r of data || []) {
      if (r.handling !== 'report_alert' || !r.is_failure) continue
      const s = bySite[r.site_key] || (bySite[r.site_key] = { count: 0, customers: new Set() })
      s.count++
      s.customers.add(r.license_key)
    }
    setSummary(Object.keys(SITE_LABELS).map((k) => ({ site: k, count: bySite[k]?.count || 0, customers: bySite[k]?.customers.size || 0 })))
  }

  useEffect(() => { load(); loadSummary() }, [])

  // 집계: 사이트 × 실패 코드 × 설정 버전
  const groups = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      const key = `${r.site_key}|${r.error_code}|${r.config_version || '-'}|${r.is_failure}`
      const g = m.get(key) || { site: r.site_key, code: r.error_code, version: r.config_version || '-', source: r.config_source, isFailure: r.is_failure, handling: r.handling, count: 0, customers: new Set(), last: r.received_at, target: r.target, stage: r.stage }
      g.count++
      g.customers.add(r.license_key)
      if (r.received_at > g.last) g.last = r.received_at
      m.set(key, g)
    }
    return [...m.values()].sort((a, b) => (b.last > a.last ? 1 : -1))
  }, [rows])

  async function handleDelete() {
    if (!filter.dateFrom || !filter.dateTo) {
      window.alert('필터 결과 삭제는 기간(시작일·종료일)을 반드시 지정해야 합니다.')
      return
    }
    let cq = supabase.from('scraping_failure_reports').select('id', { count: 'exact', head: true })
    cq = applyFilters(cq, filter)
    const { count, error: ce } = await cq
    if (ce) { window.alert(`건수 확인 실패: ${ce.message}`); return }
    if (!count) { window.alert('삭제할 리포트가 없습니다.'); return }
    if (!window.confirm(`현재 필터에 해당하는 실패 리포트 ${count}건을 삭제합니다.\n되돌릴 수 없습니다. 계속하시겠습니까?`)) return
    let dq = supabase.from('scraping_failure_reports').delete()
    dq = applyFilters(dq, filter)
    const { error: de } = await dq
    if (de) { window.alert(`삭제 실패: ${de.message}`); return }
    window.alert(`${count}건을 삭제했습니다.`)
    load()
    loadSummary()
  }

  const pageRows = rows.slice(page * PAGE, (page + 1) * PAGE)
  const set = (k) => (e) => setFilter((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div>
      <div style={styles.header}>
        <h1 style={styles.pageTitle}>자동조회 실패 현황 <span style={styles.totalBadge}>{total}건</span></h1>
      </div>

      <div style={styles.cards}>
        {summary.map((s) => (
          <div key={s.site} style={styles.summaryCard}>
            <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>{SITE_LABELS[s.site]}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.count ? 'var(--red-500)' : 'var(--gray-800)' }}>{s.count}건</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>최근 7일 사이트 변경 의심 · 고객 {s.customers}곳</div>
          </div>
        ))}
      </div>

      <div style={styles.filters}>
        <div style={styles.dateRange}>
          <input type="date" value={filter.dateFrom} onChange={set('dateFrom')} style={styles.dateInput} />
          <span style={{ color: 'var(--gray-400)', fontSize: 12 }}>~</span>
          <input type="date" value={filter.dateTo} onChange={set('dateTo')} style={styles.dateInput} />
        </div>
        <select value={filter.site} onChange={set('site')} style={styles.select}>
          <option value="">사이트 전체</option>
          {Object.entries(SITE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={filter.handling} onChange={set('handling')} style={styles.select}>
          <option value="">분류 전체</option>
          <option value="report_alert">사이트 변경 의심</option>
          <option value="report_stats">통계(고객·데이터 사유)</option>
          <option value="format_changed">양식 변경 알림</option>
        </select>
        <input placeholder="실패 코드" value={filter.code} onChange={set('code')} style={styles.smallInput} />
        <input placeholder="라이선스 키" value={filter.license} onChange={set('license')} style={styles.smallInput} />
        <input placeholder="앱 버전" value={filter.appVersion} onChange={set('appVersion')} style={{ ...styles.smallInput, width: 90 }} />
        <input placeholder="설정 버전" value={filter.configVersion} onChange={set('configVersion')} style={{ ...styles.smallInput, width: 120 }} />
        <button onClick={() => load()} style={styles.searchBtn}>조회</button>
        <button onClick={() => { setFilter(EMPTY_FILTER); load(EMPTY_FILTER) }} style={styles.ghostBtn}>초기화</button>
        <button onClick={handleDelete} style={styles.dangerBtn}>필터 결과 삭제</button>
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}
      {total > FETCH_LIMIT && <div style={styles.noteBox}>최근 {FETCH_LIMIT}건 기준으로 집계·표시합니다(전체 {total}건). 기간을 좁혀 보세요.</div>}

      <h2 style={styles.sectionTitle}>원인별 집계</h2>
      <div style={styles.card}>
        <div style={styles.tableHead}>
          <span style={{ flex: 2 }}>사이트</span>
          <span style={{ flex: 3 }}>실패 코드 / 찾던 항목</span>
          <span style={{ flex: 2 }}>설정 버전</span>
          <span style={{ flex: 1.5 }}>분류</span>
          <span style={{ flex: 1, textAlign: 'right' }}>건수</span>
          <span style={{ flex: 1, textAlign: 'right' }}>고객</span>
          <span style={{ flex: 1.5 }}>마지막</span>
        </div>
        {loading ? <div style={styles.empty}>로딩 중...</div>
          : groups.length === 0 ? <div style={styles.empty}>조회된 실패가 없습니다.</div>
            : groups.map((g) => (
              <div key={`${g.site}|${g.code}|${g.version}|${g.isFailure}`} style={styles.tableRow}>
                <span style={{ flex: 2 }}>{SITE_LABELS[g.site] || g.site}</span>
                <span style={{ flex: 3, fontFamily: 'monospace', fontSize: 12 }}>{g.code}{g.target ? <span style={{ color: 'var(--gray-500)' }}> · {g.target}</span> : null}{g.stage ? <span style={{ color: 'var(--gray-400)' }}> ({g.stage})</span> : null}</span>
                <span style={{ flex: 2, fontSize: 12 }}>{g.version} <span style={{ color: 'var(--gray-400)' }}>{g.source || ''}</span></span>
                <span style={{ flex: 1.5 }}><HandlingBadge handling={g.handling} isFailure={g.isFailure} /></span>
                <span style={{ flex: 1, textAlign: 'right', fontWeight: 700 }}>{g.count}</span>
                <span style={{ flex: 1, textAlign: 'right' }}>{g.customers.size}</span>
                <span style={{ flex: 1.5, color: 'var(--gray-600)', fontSize: 12 }}>{fmt(g.last)}</span>
              </div>
            ))}
      </div>

      <h2 style={styles.sectionTitle}>개별 리포트</h2>
      <div style={styles.card}>
        <div style={styles.tableHead}>
          <span style={{ flex: 1.5 }}>수신</span>
          <span style={{ flex: 2 }}>사이트</span>
          <span style={{ flex: 2.5 }}>실패 코드</span>
          <span style={{ flex: 1.5 }}>단계</span>
          <span style={{ flex: 2 }}>라이선스</span>
          <span style={{ flex: 1.5 }}>앱 / 설정</span>
        </div>
        {pageRows.map((r) => (
          <div key={r.id}>
            <div style={{ ...styles.tableRow, cursor: 'pointer' }} onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
              <span style={{ flex: 1.5, fontSize: 12, color: 'var(--gray-600)' }}>{fmt(r.received_at)}</span>
              <span style={{ flex: 2 }}>{SITE_LABELS[r.site_key] || r.site_key}</span>
              <span style={{ flex: 2.5, fontFamily: 'monospace', fontSize: 12 }}>{r.error_code}</span>
              <span style={{ flex: 1.5, fontSize: 12 }}>{r.stage || '—'}</span>
              <span style={{ flex: 2, fontFamily: 'monospace', fontSize: 11 }}>{r.license_key}</span>
              <span style={{ flex: 1.5, fontSize: 12 }}>{r.app_version || '—'} / {r.config_version || '—'}</span>
            </div>
            {expanded === r.id && (
              <div style={styles.detail}>
                <div><b>분류</b> <HandlingBadge handling={r.handling} isFailure={r.is_failure} /></div>
                {r.target && <div><b>찾던 항목</b> {r.target}</div>}
                {r.page_url && <div><b>화면 주소</b> {r.page_url}</div>}
                {r.query_ym && <div><b>조회 연월</b> {r.query_ym}{r.query_stage ? ` (차수 ${r.query_stage})` : ''}</div>}
                {r.message_excerpt && <div><b>메시지</b> <span style={{ fontFamily: 'monospace' }}>{r.message_excerpt}</span></div>}
                {Array.isArray(r.header_columns) && <div><b>파일 컬럼</b> {r.header_columns.join(' / ')}</div>}
                <div style={{ color: 'var(--gray-400)' }}>발생(고객 PC) {fmt(r.occurred_at)} · {r.os_version || ''} · 설정 출처 {r.config_source || '—'}</div>
              </div>
            )}
          </div>
        ))}
        <div style={styles.pagination}>
          <span style={{ color: 'var(--gray-400)', fontSize: 12 }}>{rows.length === 0 ? 0 : page * PAGE + 1}–{Math.min((page + 1) * PAGE, rows.length)} / {rows.length}건</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button style={styles.pageBtn} disabled={page === 0} onClick={() => setPage((p) => p - 1)}>←</button>
            <button style={styles.pageBtn} disabled={(page + 1) * PAGE >= rows.length} onClick={() => setPage((p) => p + 1)}>→</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export const styles = {
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  pageTitle: { fontSize: 22, fontWeight: 700, color: 'var(--gray-900)', display: 'flex', alignItems: 'center', gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: 700, color: 'var(--gray-800)', margin: '20px 0 10px' },
  totalBadge: { fontSize: 13, fontWeight: 600, color: 'var(--gray-400)', background: 'var(--gray-100)', padding: '2px 10px', borderRadius: 100 },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 },
  summaryCard: { background: 'white', borderRadius: 12, border: '1px solid var(--gray-100)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4 },
  filters: { display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' },
  smallInput: { width: 150, padding: '9px 11px', border: '1.5px solid var(--gray-200)', borderRadius: 9, fontSize: 13, outline: 'none', background: 'white' },
  select: { padding: '9px 13px', border: '1.5px solid var(--gray-200)', borderRadius: 9, fontSize: 13, outline: 'none', background: 'white', color: 'var(--gray-700)' },
  dateRange: { display: 'flex', alignItems: 'center', gap: 6 },
  dateInput: { padding: '9px 10px', border: '1.5px solid var(--gray-200)', borderRadius: 9, fontSize: 13, outline: 'none', background: 'white', color: 'var(--gray-700)' },
  searchBtn: { padding: '9px 18px', background: 'var(--blue-700)', color: 'white', border: 'none', borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  ghostBtn: { padding: '9px 14px', background: 'white', color: 'var(--gray-600)', border: '1.5px solid var(--gray-200)', borderRadius: 9, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' },
  dangerBtn: { padding: '9px 14px', background: 'white', color: 'var(--red-500)', border: '1.5px solid var(--red-500)', borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', marginLeft: 'auto' },
  card: { background: 'white', borderRadius: 14, boxShadow: '0 1px 3px rgba(0,0,0,0.06)', border: '1px solid var(--gray-100)', overflow: 'hidden' },
  tableHead: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', fontSize: 11, fontWeight: 700, color: 'var(--gray-400)', background: 'var(--gray-50)', borderBottom: '1px solid var(--gray-100)' },
  tableRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', fontSize: 13, borderBottom: '1px solid var(--gray-50)' },
  detail: { padding: '10px 16px 14px 32px', background: 'var(--gray-50)', fontSize: 12, color: 'var(--gray-700)', display: 'flex', flexDirection: 'column', gap: 4, borderBottom: '1px solid var(--gray-100)' },
  badge: { padding: '2px 8px', borderRadius: 100, fontSize: 11, fontWeight: 700 },
  empty: { padding: 32, textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 },
  errorBox: { background: 'var(--red-100)', color: 'var(--red-500)', borderRadius: 10, padding: '10px 16px', marginBottom: 12, fontSize: 13 },
  noteBox: { background: '#FFF7ED', color: '#C2410C', borderRadius: 10, padding: '10px 16px', marginBottom: 12, fontSize: 13 },
  pagination: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderTop: '1px solid var(--gray-100)' },
  pageBtn: { padding: '4px 12px', border: '1px solid var(--gray-200)', borderRadius: 6, background: 'white', fontSize: 12, color: 'var(--gray-600)' },
}
