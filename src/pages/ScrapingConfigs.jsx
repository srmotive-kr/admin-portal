import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { REMOTE_FIELDS } from '../lib/scrapingConfigFields'
import { SITE_LABELS, styles } from './ScrapingFailures'
import { auditPortal } from '../lib/opsAudit'

// 자동조회 사이트 설정(원격 JSON) — Smart HR+ 전용(smart-hr-plus docs/지능화_자동화_로드맵_검토.md §7.8.7, 2026-12-28)
// 공단 사이트 화면이 바뀌었을 때 재배포 없이 메뉴명·버튼명·컬럼 대응표 등 "허용 항목"만 바꿔 내려보낸다(결정 7).
// 흐름: 초안 → 테스트로 올리기(테스트 대상 라이선스만 받음) → 테스트 통과 표시 → 전체 활성화(결정 6).
// 되돌리기: 이전(retired) 버전을 다시 활성화. 활성 버전이 없으면 앱은 내장 기본값을 쓴다.

const SITES = Object.keys(SITE_LABELS)
const STATUS = {
  draft: { label: '초안', bg: 'var(--gray-100)', fg: 'var(--gray-600)' },
  testing: { label: '테스트 중', bg: '#FEF3C7', fg: '#B45309' },
  active: { label: '전체 적용 중', bg: '#DCFCE7', fg: '#15803D' },
  retired: { label: '이전 버전', bg: 'var(--gray-50)', fg: 'var(--gray-400)' },
}
const FIELD_LABELS = {
  url: '시작 주소',
  loginDetectSelector: '로그인 확인 표식',
  searchButtonSelector: '조회 버튼',
  'yearMonthSelector.yearSelect': '연도 선택칸',
  'yearMonthSelector.monthSelect': '월 선택칸',
  downloadedFileName: '다운로드 파일명',
  downloadedFileNamePattern: '다운로드 파일명 패턴(정규식)',
  menuPath: '메뉴 경로(단계 수 고정)',
  insuranceRadioSelector: '보험 종류 선택',
  downloadButtonSelector: '다운로드 버튼',
  employTabSelector: '고용보험 탭',
  billingButtonKeywords: '고지내역 버튼 문구(모두 포함)',
  excelSaveButtonLabel: '엑셀저장 버튼 문구',
  rrnCheckboxIdPatterns: '주민번호 공개 체크박스 id',
  noticeModalCloseIdSubstring: '공지 팝업 닫기 id 일부',
  firstTabLabelByStage: '차수별 첫 탭 이름',
  excelTabLabel: '엑셀 탭 이름',
  'columnMap.health_csv': '컬럼 대응표 — 건강보험 CSV',
  'columnMap.employ_xlsx': '컬럼 대응표 — 고용보험 고지내역',
  'columnMap.employ_durunnuri_xlsx': '컬럼 대응표 — 두루누리 지원내역',
  'columnMap.pension_xlsx': '컬럼 대응표 — 국민연금 가입자내역',
}

function fmt(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function todayVersion(existing) {
  const d = new Date()
  const base = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  let n = 1
  while (existing.includes(`${base}-${n}`)) n++
  return `${base}-${n}`
}

function isEqual(a, b) { return JSON.stringify(a) === JSON.stringify(b) }

// 저장된 config(평면 키 또는 중첩) → 항목 경로별 값
function readPath(obj, path) {
  if (!obj) return undefined
  if (Object.prototype.hasOwnProperty.call(obj, path)) return obj[path]
  return path.split('.').reduce((o, k) => (o != null && typeof o === 'object' ? o[k] : undefined), obj)
}

// 앱(remoteConfig.js validType)과 같은 기준으로 미리 검사 — 앱도 다시 검사하므로 여기선 실수 방지용
function validate(siteKey, values) {
  const errs = []
  for (const [path, v] of Object.entries(values)) {
    const f = REMOTE_FIELDS[siteKey][path]
    if (!f) { errs.push(`${path}: 변경 허용 항목이 아닙니다.`); continue }
    const name = FIELD_LABELS[path] || path
    if (f.type === 'string' && (typeof v !== 'string' || !v.trim())) errs.push(`${name}: 비어 있습니다.`)
    if (f.type === 'string[]') {
      if (!Array.isArray(v) || !v.length || v.some((x) => !String(x).trim())) errs.push(`${name}: 빈 칸이 있습니다.`)
      else if (path === 'menuPath' && Array.isArray(f.builtin) && v.length !== f.builtin.length) errs.push(`${name}: 단계 수(${f.builtin.length})는 바꿀 수 없습니다.`)
    }
    if (f.type === 'object') {
      // 값은 헤더명 하나 또는 후보 목록 — 빈 칸이 하나라도 있으면 앱이 대응표 전체를 무시하므로 막는다
      const blank = (x) => Array.isArray(x) ? (x.length === 0 || x.some((y) => !String(y).trim())) : !String(x ?? '').trim()
      const empty = Object.entries(v || {}).filter(([, x]) => blank(x)).map(([k]) => k)
      if (empty.length) errs.push(`${name}: 비어 있는 칸 — ${empty.join(', ')}`)
      const missing = (f.required || []).filter((k) => (v || {})[k] === undefined || blank(v[k]))
      if (missing.length) errs.push(`${name}: 필수 항목 누락 — ${missing.join(', ')} (필수가 빠진 대응표는 앱이 무시합니다)`)
    }
  }
  return errs
}

function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.draft
  return <span style={{ ...styles.badge, background: s.bg, color: s.fg }}>{s.label}</span>
}

// ── 항목 편집기: 내장 기본값을 보여주고, 바꿀 항목만 체크해서 값 입력 ──
function FieldEditor({ siteKey, path, field, value, onChange, readOnly }) {
  const overridden = value !== undefined
  const name = FIELD_LABELS[path] || path
  const shown = overridden ? value : field.builtin

  function toggle(on) {
    if (!on) return onChange(undefined)
    const init = field.builtin !== undefined ? JSON.parse(JSON.stringify(field.builtin))
      : field.type === 'string[]' ? [''] : field.type === 'object' ? {} : ''
    onChange(init)
  }

  return (
    <div style={{ ...ed.field, ...(overridden ? ed.fieldOn : {}) }}>
      <label style={ed.fieldHead}>
        <input type="checkbox" checked={overridden} disabled={readOnly} onChange={(e) => toggle(e.target.checked)} />
        <span style={{ fontWeight: 700, color: 'var(--gray-800)' }}>{name}</span>
        <code style={ed.path}>{path}</code>
        {!overridden && <span style={ed.builtinTag}>앱 기본값 사용</span>}
      </label>

      {field.type === 'string' && (
        <input
          style={{ ...ed.input, ...(overridden ? {} : ed.inputOff) }}
          value={shown ?? ''}
          placeholder={field.builtin === undefined ? '(앱 기본값 없음)' : ''}
          disabled={!overridden || readOnly}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {field.type === 'string[]' && (
        <div style={ed.arrayRow}>
          {(shown || []).map((x, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {i > 0 && <span style={{ color: 'var(--gray-300)' }}>{path === 'menuPath' ? '›' : ','}</span>}
              <input
                style={{ ...ed.input, width: 170, ...(overridden ? {} : ed.inputOff) }}
                value={x}
                disabled={!overridden || readOnly}
                onChange={(e) => { const n = [...value]; n[i] = e.target.value; onChange(n) }}
              />
              {overridden && !readOnly && path !== 'menuPath' && value.length > 1 && (
                <button style={ed.miniBtn} onClick={() => onChange(value.filter((_, j) => j !== i))}>×</button>
              )}
            </div>
          ))}
          {overridden && !readOnly && path !== 'menuPath' && (
            <button style={ed.miniBtn} onClick={() => onChange([...value, ''])}>+ 추가</button>
          )}
        </div>
      )}

      {field.type === 'object' && (
        <div style={ed.mapGrid}>
          <div style={ed.mapHead}>앱 내부 항목</div>
          <div style={ed.mapHead}>파일의 헤더(2줄 헤더는 상위|하위, 중복은 #2, 후보는 어느 하나만 있어도 인식)</div>
          {Object.keys({ ...(field.builtin || {}), ...(shown || {}) }).map((k) => {
            const cur = (shown || {})[k]
            const alts = Array.isArray(cur) ? cur : [cur ?? '']
            const editable = overridden && !readOnly
            // 후보가 여러 개면 배열로, 하나면 문자열로 저장(앱 형식 그대로)
            const setAlts = (next) => onChange({ ...value, [k]: next.length > 1 ? next : (next[0] ?? '') })
            return (
              <FragmentRow key={k}>
                <div style={ed.mapKey}>
                  {k}{(field.required || []).includes(k) && <span style={{ color: 'var(--red-500)' }}> *</span>}
                </div>
                <div style={ed.arrayRow}>
                  {alts.map((x, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4, flex: alts.length > 1 ? '1 1 160px' : '1 1 100%' }}>
                      {i > 0 && <span style={{ fontSize: 11, color: 'var(--gray-400)', whiteSpace: 'nowrap' }}>또는</span>}
                      <input
                        style={{ ...ed.input, ...(overridden ? {} : ed.inputOff) }}
                        value={x}
                        disabled={!editable}
                        onChange={(e) => { const n = [...alts]; n[i] = e.target.value; setAlts(n) }}
                      />
                      {editable && alts.length > 1 && (
                        <button style={ed.miniBtn} title="이 후보 빼기" onClick={() => setAlts(alts.filter((_, j) => j !== i))}>×</button>
                      )}
                    </div>
                  ))}
                  {editable && <button style={ed.miniBtn} title="이 헤더 이름 중 어느 하나만 있어도 인식" onClick={() => setAlts([...alts, ''])}>+ 후보</button>}
                </div>
              </FragmentRow>
            )
          })}
        </div>
      )}

      {overridden && field.builtin !== undefined && !isEqual(value, field.builtin) && (
        <div style={ed.diffNote}>앱 기본값: {typeof field.builtin === 'string' ? field.builtin : JSON.stringify(field.builtin)}</div>
      )}
    </div>
  )
}
function FragmentRow({ children }) { return <>{children}</> }

function ConfigEditor({ siteKey, initial, onCancel, onSaved }) {
  const isNew = !initial.id
  const readOnly = initial.status && initial.status !== 'draft'
  const fields = REMOTE_FIELDS[siteKey]
  const [version, setVersion] = useState(initial.version)
  const [minApp, setMinApp] = useState(initial.min_app_version || '')
  const [note, setNote] = useState(initial.note || '')
  const [values, setValues] = useState(() => {
    const v = {}
    for (const p of Object.keys(fields)) {
      const x = readPath(initial.config, p)
      if (x !== undefined) v[p] = x
    }
    return v
  })
  const [saving, setSaving] = useState(false)

  const changedCount = Object.keys(values).length

  async function save() {
    if (!version.trim()) return alert('버전 이름을 입력해 주세요.')
    if (minApp && !/^\d+(\.\d+){0,2}$/.test(minApp.trim())) return alert('최소 앱 버전은 1.4.0 같은 형식으로 입력해 주세요.')
    const errs = validate(siteKey, values)
    if (errs.length) return alert(`저장할 수 없습니다.\n\n${errs.join('\n')}`)
    if (!changedCount && !confirm('바꾼 항목이 없습니다(앱 기본값과 같음). 그래도 저장할까요?')) return
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    const row = { site_key: siteKey, version: version.trim(), config: values, min_app_version: minApp.trim() || null, note: note.trim() || null }
    const res = isNew
      ? await supabase.from('scraping_site_configs').insert({ ...row, status: 'draft', created_by: user?.email || null })
      : await supabase.from('scraping_site_configs').update(row).eq('id', initial.id).eq('status', 'draft')
    setSaving(false)
    if (res.error) return alert(`저장 실패: ${res.error.message}`)
    onSaved()
  }

  return (
    <div style={{ ...styles.card, padding: 18, marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 15 }}>{isNew ? '새 버전' : readOnly ? '버전 보기' : '초안 수정'} — {SITE_LABELS[siteKey]}</strong>
        {initial.status && <StatusBadge status={initial.status} />}
        <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>바꾼 항목 {changedCount}개</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <label style={ed.metaLabel}>버전
          <input style={{ ...ed.input, width: 150 }} value={version} disabled={readOnly} onChange={(e) => setVersion(e.target.value)} />
        </label>
        <label style={ed.metaLabel}>최소 앱 버전
          <input style={{ ...ed.input, width: 90 }} value={minApp} placeholder="전체" disabled={readOnly} onChange={(e) => setMinApp(e.target.value)} />
        </label>
        <label style={{ ...ed.metaLabel, flex: 1, minWidth: 240 }}>메모(무엇을 왜 바꿨는지)
          <input style={ed.input} value={note} disabled={readOnly} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      {readOnly && <div style={styles.noteBox}>초안이 아닌 버전은 수정할 수 없습니다. 바꾸려면 "이 버전으로 새 초안"을 만드세요.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Object.entries(fields).map(([p, f]) => (
          <FieldEditor
            key={p}
            siteKey={siteKey}
            path={p}
            field={f}
            value={values[p]}
            readOnly={readOnly}
            onChange={(v) => setValues((prev) => { const n = { ...prev }; if (v === undefined) delete n[p]; else n[p] = v; return n })}
          />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
        <button style={styles.ghostBtn} onClick={onCancel}>{readOnly ? '닫기' : '취소'}</button>
        {!readOnly && <button style={styles.searchBtn} disabled={saving} onClick={save}>{saving ? '저장 중…' : '초안 저장'}</button>}
      </div>
    </div>
  )
}

// ── 테스트 대상 라이선스 ──
function TesterPanel() {
  const [rows, setRows] = useState([])
  const [key, setKey] = useState('')
  const [memo, setMemo] = useState('')
  const [err, setErr] = useState('')

  async function load() {
    const { data, error } = await supabase.from('scraping_config_testers').select('*').order('created_at')
    if (error) setErr(`조회 실패: ${error.message}`)
    setRows(data || [])
  }
  useEffect(() => { load() }, [])

  async function add() {
    const k = key.trim()
    if (!k) return
    const { data: lic, error: le } = await supabase.from('licenses').select('license_key').eq('license_key', k).maybeSingle()
    if (le) return alert(`라이선스 확인 실패: ${le.message}`)
    if (!lic) return alert('등록되지 않은 라이선스 키입니다.')
    const { error } = await supabase.from('scraping_config_testers').insert({ license_key: k, note: memo.trim() || null })
    if (error) return alert(error.code === '23505' ? '이미 테스트 대상입니다.' : `추가 실패: ${error.message}`)
    setKey(''); setMemo(''); load()
  }

  async function remove(k) {
    if (!confirm(`${k}\n테스트 대상에서 뺄까요? 이후 이 라이선스는 전체 적용 버전만 받습니다.`)) return
    const { error } = await supabase.from('scraping_config_testers').delete().eq('license_key', k)
    if (error) return alert(`삭제 실패: ${error.message}`)
    load()
  }

  return (
    <>
      <h2 style={styles.sectionTitle}>테스트 대상 라이선스 <span style={styles.totalBadge}>{rows.length}개</span></h2>
      <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 8 }}>
        "테스트 중" 버전은 여기 등록된 라이선스만 받습니다(나머지는 전체 적용 버전 또는 앱 기본값).
      </div>
      {err && <div style={styles.errorBox}>{err}</div>}
      <div style={styles.filters}>
        <input style={{ ...styles.smallInput, width: 260 }} placeholder="라이선스 키" value={key} onChange={(e) => setKey(e.target.value)} />
        <input style={{ ...styles.smallInput, width: 220 }} placeholder="메모(예: 개발사 테스트 PC)" value={memo} onChange={(e) => setMemo(e.target.value)} />
        <button style={styles.searchBtn} onClick={add}>추가</button>
      </div>
      <div style={styles.card}>
        {rows.length === 0 && <div style={styles.empty}>테스트 대상이 없습니다. 테스트로 올린 버전을 받을 라이선스가 없습니다.</div>}
        {rows.map((r) => (
          <div key={r.license_key} style={styles.tableRow}>
            <code style={{ flex: 1 }}>{r.license_key}</code>
            <span style={{ flex: 1, color: 'var(--gray-600)' }}>{r.note || '—'}</span>
            <span style={{ width: 110, color: 'var(--gray-400)', fontSize: 12 }}>{fmt(r.created_at)}</span>
            <button style={styles.pageBtn} onClick={() => remove(r.license_key)}>빼기</button>
          </div>
        ))}
      </div>
    </>
  )
}

// ── 현재 적용값: 허용 항목마다 지금 고객 앱이 실제로 쓰는 값과 출처(앱 기본값/전체 적용 버전),
//    테스트 중 버전이 있으면 테스트 대상에게 달라지는 값도 함께 ──
function showValue(v) {
  if (v === undefined) return <span style={{ color: 'var(--gray-300)' }}>(없음)</span>
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.join(' › ')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {Object.entries(v).map(([k, x]) => <span key={k}><span style={{ color: 'var(--gray-400)' }}>{k}</span> → {Array.isArray(x) ? x.join(' 또는 ') : x}</span>)}
    </div>
  )
}

function CurrentValues({ siteKey, active, testing }) {
  const [open, setOpen] = useState(true)
  const fields = REMOTE_FIELDS[siteKey]
  const list = Object.entries(fields).map(([p, f]) => {
    const a = active ? readPath(active.config, p) : undefined
    const t = testing ? readPath(testing.config, p) : undefined
    const cur = a !== undefined ? a : f.builtin
    return { p, cur, fromVersion: a !== undefined, testDiff: t !== undefined && !isEqual(t, cur) ? t : undefined }
  })
  const overridden = list.filter((x) => x.fromVersion).length
  return (
    <>
      <h2 style={{ ...styles.sectionTitle, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }} onClick={() => setOpen(!open)}>
        <span>{open ? '▾' : '▸'} 현재 적용값</span>
        <span style={styles.totalBadge}>{list.length}개 항목 · {active ? `${active.version}에서 바꾼 항목 ${overridden}개` : '전부 앱 기본값'}</span>
      </h2>
      {open && (
        <div style={{ ...styles.card, marginBottom: 16 }}>
          <div style={styles.tableHead}>
            <span style={{ width: 220 }}>항목</span>
            <span style={{ flex: 1 }}>전체 고객에게 적용 중인 값</span>
            <span style={{ width: 150 }}>출처</span>
            {testing && <span style={{ flex: 1 }}>테스트 대상에게 달라지는 값({testing.version})</span>}
          </div>
          {list.map((x) => (
            <div key={x.p} style={{ ...styles.tableRow, alignItems: 'flex-start' }}>
              <span style={{ width: 220 }}>
                <div style={{ fontWeight: 600, color: 'var(--gray-800)' }}>{FIELD_LABELS[x.p] || x.p}</div>
                <code style={{ fontSize: 11, color: 'var(--gray-400)' }}>{x.p}</code>
              </span>
              <span style={{ flex: 1, wordBreak: 'break-all', fontSize: 12 }}>{showValue(x.cur)}</span>
              <span style={{ width: 150 }}>
                {x.fromVersion
                  ? <span style={{ ...styles.badge, background: '#DCFCE7', color: '#15803D' }}>버전 {active.version}</span>
                  : <span style={{ ...styles.badge, background: 'var(--gray-100)', color: 'var(--gray-600)' }}>앱 기본값</span>}
              </span>
              {testing && (
                <span style={{ flex: 1, wordBreak: 'break-all', fontSize: 12, color: '#B45309' }}>
                  {x.testDiff !== undefined ? showValue(x.testDiff) : <span style={{ color: 'var(--gray-300)' }}>같음</span>}
                </span>
              )}
            </div>
          ))}
          <div style={{ padding: '10px 16px', fontSize: 11, color: 'var(--gray-400)' }}>
            앱 기본값은 어드민포탈에 저장된 앱 내장값 사본 기준입니다. 서버 응답을 받지 못한 고객 PC는 마지막으로 받은 설정 또는 앱 기본값을 씁니다.
          </div>
        </div>
      )}
    </>
  )
}

export default function ScrapingConfigs() {
  const [site, setSite] = useState(SITES[0])
  const [rows, setRows] = useState([])
  const [failCounts, setFailCounts] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)

  async function load(s = site) {
    setLoading(true)
    setError('')
    const [cfg, rep] = await Promise.all([
      supabase.from('scraping_site_configs').select('*').eq('site_key', s).order('created_at', { ascending: false }),
      supabase.from('scraping_failure_reports').select('config_version, config_source').eq('site_key', s).eq('is_failure', true)
        .gte('received_at', new Date(Date.now() - 30 * 86400000).toISOString()).limit(5000),
    ])
    if (cfg.error) setError(`조회 실패: ${cfg.error.message}`)
    setRows(cfg.data || [])
    const counts = {}
    let builtin = 0
    for (const r of rep.data || []) {
      if (r.config_source === 'builtin') { builtin++; continue }
      counts[r.config_version || '—'] = (counts[r.config_version || '—'] || 0) + 1
    }
    counts.__builtin = builtin
    setFailCounts(counts)
    setLoading(false)
  }
  useEffect(() => { setEditing(null); load(site) }, [site])

  const active = rows.find((r) => r.status === 'active')
  const testing = rows.find((r) => r.status === 'testing')
  const versions = useMemo(() => rows.map((r) => r.version), [rows])

  async function run(fn) {
    setBusy(true)
    try { await fn() } catch (e) { alert(e.message) }
    setBusy(false)
    load()
  }
  async function upd(id, patch, extra) {
    let q = supabase.from('scraping_site_configs').update(patch).eq('id', id)
    if (extra) q = extra(q)
    const { error } = await q
    if (error) throw new Error(`변경 실패: ${error.message}`)
  }

  const toTesting = (r) => run(async () => {
    const msg = testing
      ? `"${r.version}"을 테스트로 올립니다.\n현재 테스트 중인 "${testing.version}"은 초안으로 내려갑니다.`
      : `"${r.version}"을 테스트로 올립니다.\n테스트 대상 라이선스가 다음 자동조회 때 이 설정을 받습니다.`
    if (!confirm(msg)) return
    if (testing) await upd(testing.id, { status: 'draft', test_passed_at: null })
    await upd(r.id, { status: 'testing', test_passed_at: null })
    await auditPortal('config_to_testing', { site_key: site, version: r.version, config_id: r.id, replaced: testing?.version ?? null })
  })
  const markPassed = (r) => run(async () => {
    if (!confirm(`"${r.version}" — 테스트 대상 PC에서 실제 자동조회가 성공했음을 확인했습니까?`)) return
    await upd(r.id, { test_passed_at: new Date().toISOString() })
    await auditPortal('config_test_passed', { site_key: site, version: r.version, config_id: r.id })
  })
  const backToDraft = (r) => run(async () => {
    if (!confirm(`"${r.version}"을 초안으로 내립니다. 테스트 대상도 더 이상 이 설정을 받지 않습니다.`)) return
    await upd(r.id, { status: 'draft', test_passed_at: null })
    await auditPortal('config_to_draft', { site_key: site, version: r.version, config_id: r.id })
  })
  const activate = (r, isRollback) => run(async () => {
    if (!isRollback && !r.test_passed_at) return alert('테스트 통과 표시가 된 버전만 전체 활성화할 수 있습니다.')
    const msg = `${isRollback ? '되돌리기' : '전체 활성화'}: "${r.version}"\n\n모든 고객이 다음 자동조회 때 이 설정을 받습니다.` +
      (active ? `\n현재 적용 중인 "${active.version}"은 이전 버전으로 바뀝니다(나중에 되돌리기 가능).` : '')
    if (!confirm(msg)) return
    if (active) await upd(active.id, { status: 'retired' })
    await upd(r.id, { status: 'active', activated_at: new Date().toISOString() })
    await auditPortal(isRollback ? 'rollback' : 'activate', { site_key: site, version: r.version, config_id: r.id, previous: active?.version ?? null })
  })
  const deactivateAll = () => run(async () => {
    if (!active) return
    if (!confirm(`"${active.version}" 적용을 중단하고 모든 고객을 앱 기본값으로 되돌립니다.\n(앱은 다음 자동조회 때 저장해 둔 설정도 지웁니다.)`)) return
    await upd(active.id, { status: 'retired' })
    await auditPortal('stop', { site_key: site, version: active.version, config_id: active.id })
  })
  const remove = (r) => run(async () => {
    if (!confirm(`초안 "${r.version}"을 삭제할까요?`)) return
    const { error } = await supabase.from('scraping_site_configs').delete().eq('id', r.id).eq('status', 'draft')
    if (error) throw new Error(`삭제 실패: ${error.message}`)
    await auditPortal('config_draft_deleted', { site_key: site, version: r.version, config_id: r.id })
  })

  function newFrom(base) {
    setEditing({ version: todayVersion(versions), config: base?.config || {}, min_app_version: base?.min_app_version || '', note: '' })
  }

  return (
    <div>
      <div style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 14, lineHeight: 1.6 }}>
        공단 사이트의 메뉴명·버튼명·엑셀 헤더가 바뀌었을 때, 앱 재배포 없이 허용된 항목만 바꿔 내려보냅니다.
        메뉴 단계 수나 조회 흐름 자체가 바뀐 경우는 앱 수정·재배포가 필요합니다.
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        {SITES.map((s) => (
          <button key={s} onClick={() => setSite(s)} style={{ ...styles.ghostBtn, ...(s === site ? ed.tabOn : {}) }}>{SITE_LABELS[s]}</button>
        ))}
      </div>

      <div style={styles.cards}>
        <div style={styles.summaryCard}>
          <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>전체 고객에게 적용 중</span>
          <strong style={{ fontSize: 15 }}>{active ? active.version : '앱 기본값'}</strong>
          {active && <span style={{ fontSize: 12, color: 'var(--gray-400)' }}>{fmt(active.activated_at)}부터</span>}
        </div>
        <div style={styles.summaryCard}>
          <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>테스트 대상에게 적용 중</span>
          <strong style={{ fontSize: 15 }}>{testing ? testing.version : '없음'}</strong>
          {testing && <span style={{ fontSize: 12, color: testing.test_passed_at ? '#15803D' : '#B45309' }}>{testing.test_passed_at ? `테스트 통과 ${fmt(testing.test_passed_at)}` : '테스트 통과 전'}</span>}
        </div>
        <div style={styles.summaryCard}>
          <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>최근 30일 실패(앱 기본값으로 실행)</span>
          <strong style={{ fontSize: 15 }}>{failCounts.__builtin || 0}건</strong>
        </div>
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}

      {!loading && <CurrentValues siteKey={site} active={active} testing={testing} />}

      {editing ? (
        <ConfigEditor siteKey={site} initial={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />
      ) : (
        <div style={{ ...styles.filters, justifyContent: 'flex-end' }}>
          {active && <button style={{ ...styles.dangerBtn, marginLeft: 0 }} disabled={busy} onClick={deactivateAll}>적용 중단(앱 기본값으로)</button>}
          <button style={styles.searchBtn} onClick={() => newFrom(active)}>{active ? '적용 중인 버전으로 새 초안' : '새 초안'}</button>
        </div>
      )}

      <div style={styles.card}>
        <div style={styles.tableHead}>
          <span style={{ width: 140 }}>버전</span>
          <span style={{ width: 90 }}>상태</span>
          <span style={{ width: 70 }}>바꾼 항목</span>
          <span style={{ width: 70 }}>최소 앱</span>
          <span style={{ flex: 1 }}>메모</span>
          <span style={{ width: 80 }}>30일 실패</span>
          <span style={{ width: 110 }}>만든 때</span>
          <span style={{ width: 290 }}>작업</span>
        </div>
        {loading && <div style={styles.empty}>불러오는 중…</div>}
        {!loading && rows.length === 0 && <div style={styles.empty}>등록된 버전이 없습니다. 지금은 모든 고객이 앱 기본값으로 조회합니다.</div>}
        {!loading && rows.map((r) => (
          <div key={r.id} style={styles.tableRow}>
            <code style={{ width: 140 }}>{r.version}</code>
            <span style={{ width: 90 }}><StatusBadge status={r.status} /></span>
            <span style={{ width: 70 }}>{Object.keys(r.config || {}).length}개</span>
            <span style={{ width: 70, color: 'var(--gray-500)' }}>{r.min_app_version || '전체'}</span>
            <span style={{ flex: 1, color: 'var(--gray-600)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.note || ''}>{r.note || '—'}</span>
            <span style={{ width: 80, color: failCounts[r.version] ? 'var(--red-500)' : 'var(--gray-400)', fontWeight: failCounts[r.version] ? 700 : 400 }}>{failCounts[r.version] || 0}건</span>
            <span style={{ width: 110, color: 'var(--gray-400)', fontSize: 12 }}>{fmt(r.created_at)}</span>
            <span style={{ width: 290, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <button style={styles.pageBtn} onClick={() => setEditing(r)}>{r.status === 'draft' ? '수정' : '보기'}</button>
              {r.status === 'draft' && <>
                <button style={styles.pageBtn} disabled={busy} onClick={() => toTesting(r)}>테스트로 올리기</button>
                <button style={styles.pageBtn} disabled={busy} onClick={() => remove(r)}>삭제</button>
              </>}
              {r.status === 'testing' && <>
                {!r.test_passed_at && <button style={styles.pageBtn} disabled={busy} onClick={() => markPassed(r)}>테스트 통과 표시</button>}
                <button style={{ ...styles.pageBtn, ...(r.test_passed_at ? ed.primaryMini : {}) }} disabled={busy} onClick={() => activate(r, false)}>전체 활성화</button>
                <button style={styles.pageBtn} disabled={busy} onClick={() => backToDraft(r)}>초안으로</button>
              </>}
              {r.status === 'retired' && <button style={styles.pageBtn} disabled={busy} onClick={() => activate(r, true)}>되돌리기</button>}
              {r.status !== 'draft' && <button style={styles.pageBtn} onClick={() => newFrom(r)}>이 버전으로 새 초안</button>}
            </span>
          </div>
        ))}
      </div>

      <TesterPanel />
    </div>
  )
}

const ed = {
  field: { border: '1px solid var(--gray-100)', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6, background: 'white' },
  fieldOn: { borderColor: 'var(--blue-700)', background: '#F8FAFF' },
  fieldHead: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', flexWrap: 'wrap' },
  path: { fontSize: 11, color: 'var(--gray-400)' },
  builtinTag: { fontSize: 11, color: 'var(--gray-400)', marginLeft: 'auto' },
  input: { width: '100%', boxSizing: 'border-box', padding: '7px 10px', border: '1.5px solid var(--gray-200)', borderRadius: 8, fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' },
  inputOff: { background: 'var(--gray-50)', color: 'var(--gray-400)' },
  arrayRow: { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  miniBtn: { padding: '4px 8px', border: '1px solid var(--gray-200)', borderRadius: 6, background: 'white', fontSize: 12, color: 'var(--gray-600)', cursor: 'pointer' },
  mapGrid: { display: 'grid', gridTemplateColumns: 'minmax(140px, 220px) 1fr', gap: 4, alignItems: 'center' },
  mapHead: { fontSize: 11, fontWeight: 700, color: 'var(--gray-400)' },
  mapKey: { fontSize: 12, color: 'var(--gray-700)' },
  diffNote: { fontSize: 11, color: 'var(--gray-500)', wordBreak: 'break-all' },
  metaLabel: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--gray-600)' },
  tabOn: { background: 'var(--blue-700)', color: 'white', borderColor: 'var(--blue-700)', fontWeight: 700 },
  primaryMini: { background: 'var(--blue-700)', color: 'white', borderColor: 'var(--blue-700)' },
}
