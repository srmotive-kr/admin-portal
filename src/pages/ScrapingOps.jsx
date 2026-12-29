import { Fragment, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabaseClient'
import { auditPortal, currentActor } from '../lib/opsAudit'
import { styles } from './ScrapingFailures'

// 자동조회 관리 > 공단 모니터링(옛 이름: 운영 작업) — smart-hr-plus docs/지능화_자동화_로드맵_검토.md §7.8.10.7 (2026-12-28)
// 개발 PC 상태, 지시(지금 점검·진단·테스트 재실행), 작업 목록(취소·결과 보고), 정기 점검 설정(여러 일정·로그인
// 대기·AI 호출 상한), 텔레그램 지시 켜기/끄기, OTP 앱 등록(결정 17), 감사 기록.
// 지시는 ops_jobs 대기열에 source='portal'로 넣고, 개발 PC 운영 프로그램이 가져가 실행한다(텔레그램 지시와 같은 경로).

const SITE_SHORT = { si4n_health: '건강', comwel_employ: '고용', edi_nps_pension: '연금' }
const SITE_KEYS = Object.keys(SITE_SHORT)
const KIND_LABELS = { diagnose: '진단', test: '테스트', scheduled_check: '정기 점검', rate_survey: '법정 기준값 조사' }
const STATUS_LABELS = { queued: '대기', claimed: '시작', waiting_login: '로그인 대기', running: '실행 중', done: '완료', failed: '실패', skipped: '건너뜀', cancelled: '취소' }
const STATUS_COLORS = {
  queued: ['#F1F5F9', '#475569'], claimed: ['#DBEAFE', '#1D4ED8'], waiting_login: ['#FEF3C7', '#B45309'], running: ['#DBEAFE', '#1D4ED8'],
  done: ['#DCFCE7', '#15803D'], failed: ['#FEE2E2', '#B91C1C'], skipped: ['#F1F5F9', '#64748B'], cancelled: ['#F1F5F9', '#64748B'],
}
const ACTIVE_STATUSES = ['queued', 'claimed', 'waiting_login', 'running']
const SOURCE_LABELS = { telegram: '텔레그램', portal: '포탈', schedule: '정기', alert: '알림', auto: '자동', agent: '개발 PC', server: '서버' }
const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일']   // ISO 요일 1~7
// 표 칸 — 화면이 좁으면 줄어들고 넘치는 글자는 …(가로 스크롤바 없이). 전체 내용은 title/펼치기로
const cell = (w, extra) => ({ flex: `0 1 ${w}px`, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...extra })
const sitesText = (keys) => (keys || []).map((k) => SITE_SHORT[k] || k).join('·')

const OFFLINE_MS = 2 * 60_000

function fmt(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

async function opsPortal(action, extra = {}) {
  const { data, error } = await supabase.functions.invoke('ops-portal', { body: { action, ...extra } })
  if (error) throw new Error(error.message)
  return data
}

function Section({ title, children, note }) {
  return (
    <div style={{ ...styles.card, padding: 18, marginBottom: 16 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-800)', marginBottom: note ? 4 : 12 }}>{title}</div>
      {note && <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 12, lineHeight: 1.6 }}>{note}</div>}
      {children}
    </div>
  )
}

function AgentStatus() {
  const [row, setRow] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(null)
  async function load() {
    const { data } = await supabase.from('ops_agent_status').select('*').order('last_seen_at', { ascending: false }).limit(1).maybeSingle()
    setRow(data || null)
    if (data?.busy_job_id) {
      const { data: j } = await supabase.from('ops_jobs').select('kind, site_keys, status, progress').eq('id', data.busy_job_id).maybeSingle()
      setBusy(j || null)
    } else setBusy(null)
    setLoaded(true)
  }
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t) }, [])
  const online = row && Date.now() - new Date(row.last_seen_at).getTime() < OFFLINE_MS
  return (
    <Section title="개발 PC" note="개발 PC 운영 프로그램이 10초마다 보내는 신호 기준. 2분 넘게 신호가 없으면 오프라인 — 그동안 지시는 대기열에 남았다가 PC가 켜지면 실행됩니다.">
      {!loaded ? <div style={styles.empty}>불러오는 중…</div> : (
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 13 }}>
          <div><span style={{ color: 'var(--gray-500)' }}>상태 </span><strong style={{ color: online ? '#15803D' : 'var(--red-500)' }}>{online ? '● 온라인' : '● 오프라인'}</strong></div>
          <div><span style={{ color: 'var(--gray-500)' }}>마지막 신호 </span>{fmt(row?.last_seen_at)}</div>
          <div><span style={{ color: 'var(--gray-500)' }}>프로그램 </span>{row?.agent_version || '—'}</div>
          <div><span style={{ color: 'var(--gray-500)' }}>로그인된 사이트 </span>{row?.logged_in_sites?.length ? sitesText(row.logged_in_sites) : '없음'}</div>
          <div><span style={{ color: 'var(--gray-500)' }}>진행 중 작업 </span>{busy ? `${KIND_LABELS[busy.kind] || busy.kind} ${sitesText(busy.site_keys)} — ${STATUS_LABELS[busy.status] || busy.status}${busy.progress ? ` (${busy.progress})` : ''}` : '없음'}</div>
        </div>
      )}
    </Section>
  )
}

const ENROLL_TTL_MS = 10 * 60_000   // 서버(ops-portal)의 등록 유효 시간과 같게

function OtpEnroll() {
  const [status, setStatus] = useState(null)
  const [qr, setQr] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [startedAt, setStartedAt] = useState(0)
  const [now, setNow] = useState(Date.now())

  // 남은 시간 표시 + 만료되면 QR을 지우고 처음 단계로(만료된 QR로 확인을 반복하지 않게)
  useEffect(() => {
    if (!qr) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [qr])
  const remain = qr ? Math.max(0, startedAt + ENROLL_TTL_MS - now) : 0
  useEffect(() => {
    if (qr && remain === 0) { resetQr(); alert('등록 시간(10분)이 지나 QR을 지웠습니다. [OTP 등록 시작]을 다시 눌러 새 QR로 등록해 주세요.\n휴대폰에 이미 등록한 이전 코드는 지우고 새 QR로 다시 등록해야 합니다.') }
  }, [qr, remain])
  function resetQr() { setQr(''); setSecret(''); setCode(''); setStartedAt(0) }

  async function load() {
    try { setStatus(await opsPortal('totp_status')) } catch (e) { setStatus({ error: e.message }) }
  }
  useEffect(() => { load() }, [])

  async function start() {
    if (status?.enrolled && !confirm('이미 등록된 OTP가 있습니다. 새로 등록하면 이전 휴대폰의 코드는 바로 쓸 수 없게 됩니다. 계속할까요?')) return
    setBusy(true)
    try {
      const r = await opsPortal('totp_enroll_start')
      if (!r?.otpauth_uri) throw new Error(r?.error || '등록 시작 실패')
      setQr(await QRCode.toDataURL(r.otpauth_uri, { width: 220, margin: 1 }))
      setSecret(r.secret)
      setCode('')
      setStartedAt(Date.now())
      setNow(Date.now())
    } catch (e) { alert(`OTP 등록을 시작하지 못했습니다.\n${e.message}`) }
    setBusy(false)
  }

  async function confirmCode() {
    if (!/^\d{6}$/.test(code.trim())) return alert('OTP 앱에 보이는 6자리 숫자를 입력해 주세요.')
    setBusy(true)
    try {
      const r = await opsPortal('totp_enroll_confirm', { code: code.trim() })
      if (!r?.ok) {
        // 서버가 만료라고 답하면 QR을 지우고 처음 단계로
        if (r?.expired) resetQr()
        alert(r?.error || '등록 실패'); setBusy(false); return
      }
      resetQr()
      alert('OTP 등록이 끝났습니다. 이제 텔레그램에서 전체 활성화·되돌리기·적용 중단을 할 때 이 앱의 숫자를 답장하면 됩니다.')
      await load()
    } catch (e) { alert(`OTP 등록 확인 실패\n${e.message}`) }
    setBusy(false)
  }

  return (
    <Section
      title="OTP 앱 등록"
      note="텔레그램에서 고객에게 영향이 가는 지시(전체 활성화·되돌리기·적용 중단)를 실행할 때 휴대폰 OTP 앱(Google Authenticator, Microsoft Authenticator 등)의 6자리를 확인합니다. QR은 이 화면에서 한 번만 보여 줍니다."
    >
      {status?.error && <div style={styles.errorBox}>상태 확인 실패: {status.error}</div>}
      {status && !status.error && (
        <div style={{ fontSize: 13, marginBottom: 12 }}>
          {status.enrolled
            ? <span style={{ color: '#15803D', fontWeight: 700 }}>● 등록됨 <span style={{ color: 'var(--gray-500)', fontWeight: 400 }}>({fmt(status.enrolled_at)}, {status.enrolled_by})</span></span>
            : <span style={{ color: 'var(--red-500)', fontWeight: 700 }}>● 등록 안 됨 — 텔레그램에서 활성화·되돌리기·적용 중단 불가</span>}
        </div>
      )}
      {!qr ? (
        <button style={styles.searchBtn} disabled={busy} onClick={start}>{status?.enrolled ? '휴대폰 바꿈 — 다시 등록' : 'OTP 등록 시작'}</button>
      ) : (
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <img src={qr} alt="OTP 등록 QR" width={220} height={220} style={{ border: '1px solid var(--gray-200)', borderRadius: 8 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, maxWidth: 420 }}>
            <div>1. 휴대폰 OTP 앱에서 <strong>+ → QR 코드 스캔</strong>으로 왼쪽 QR을 찍습니다.</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>스캔이 안 되면 "설정 키 입력"에 아래 키를 넣으세요(시간 기준).<br /><code style={{ wordBreak: 'break-all' }}>{secret}</code></div>
            <div>2. 앱에 생긴 "Smart HR+ 운영"의 6자리를 입력하고 <strong>확인</strong>을 누릅니다. 확인까지 눌러야 등록이 끝납니다.</div>
            <div style={{ fontSize: 12, color: remain < 120_000 ? 'var(--red-500)' : 'var(--gray-500)' }}>남은 시간 {Math.floor(remain / 60000)}:{String(Math.floor((remain % 60000) / 1000)).padStart(2, '0')}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input style={{ ...styles.smallInput, width: 120, letterSpacing: 2 }} inputMode="numeric" maxLength={6} placeholder="6자리" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              <button style={styles.searchBtn} disabled={busy} onClick={confirmCode}>확인</button>
              <button style={styles.ghostBtn} disabled={busy} onClick={resetQr}>취소</button>
            </div>
          </div>
        </div>
      )}
    </Section>
  )
}

function TelegramSwitch() {
  const [enabled, setEnabled] = useState(null)
  const [meta, setMeta] = useState(null)
  async function load() {
    const { data } = await supabase.from('ops_settings').select('value, updated_at, updated_by').eq('key', 'telegram_commands_enabled').maybeSingle()
    setEnabled(data ? data.value !== false : true)
    setMeta(data)
  }
  useEffect(() => { load() }, [])

  async function toggle() {
    const next = !enabled
    if (!confirm(next ? '텔레그램 지시를 다시 켭니다.' : '텔레그램 지시를 끕니다. 이후 텔레그램 명령·버튼은 모두 무시됩니다(알림은 계속 옵니다).')) return
    const actor = await currentActor()
    const { error } = await supabase.from('ops_settings').upsert({ key: 'telegram_commands_enabled', value: next, updated_at: new Date().toISOString(), updated_by: actor }, { onConflict: 'key' })
    if (error) return alert(`변경 실패: ${error.message}`)
    await auditPortal(next ? 'telegram_enabled' : 'telegram_disabled', null, 'ok', actor)
    load()
  }

  return (
    <Section title="텔레그램 지시" note="휴대폰 분실 등으로 텔레그램 지시를 막아야 할 때 끕니다. OTP를 3번 틀리면 서버가 자동으로 끄며, 다시 켜기는 여기서만 가능합니다.">
      {enabled === null ? <div style={styles.empty}>불러오는 중…</div> : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 13 }}>
          <strong style={{ color: enabled ? '#15803D' : 'var(--red-500)' }}>{enabled ? '● 켜짐' : '● 꺼짐'}</strong>
          {meta?.updated_by && <span style={{ color: 'var(--gray-500)' }}>마지막 변경 {fmt(meta.updated_at)} · {meta.updated_by}</span>}
          <button style={enabled ? styles.dangerBtn : styles.searchBtn} onClick={toggle}>{enabled ? '끄기' : '켜기'}</button>
        </div>
      )}
    </Section>
  )
}

function SiteChecks({ value, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
      {SITE_KEYS.map((k) => (
        <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
          <input type="checkbox" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? SITE_KEYS.filter((x) => x === k || value.includes(x)) : value.filter((x) => x !== k))} />
          {SITE_SHORT[k]}
        </label>
      ))}
    </div>
  )
}

// ── 지시 — 텔레그램 버튼과 같은 대기열(ops_jobs)에 넣는다 ──
function OpsCommands({ onQueued }) {
  const [sites, setSites] = useState(SITE_KEYS)
  const [busy, setBusy] = useState(false)

  async function pcOnline() {
    const { data } = await supabase.from('ops_agent_status').select('last_seen_at').order('last_seen_at', { ascending: false }).limit(1).maybeSingle()
    return !!data && Date.now() - new Date(data.last_seen_at).getTime() < OFFLINE_MS
  }

  // 같은 사이트·같은 종류의 작업이 대기·진행 중이면 새로 넣지 않는다(텔레그램과 같은 규칙)
  async function enqueueOne(kind, siteKey, params, actor) {
    const { data: dup } = await supabase.from('ops_jobs').select('id, status').eq('kind', kind).contains('site_keys', [siteKey]).in('status', ACTIVE_STATUSES).limit(1).maybeSingle()
    if (dup) return `${SITE_SHORT[siteKey]}: 이미 ${STATUS_LABELS[dup.status]} 중`
    const { data, error } = await supabase.from('ops_jobs').insert({ kind, site_keys: [siteKey], params, source: 'portal', requested_by: actor }).select('id').single()
    if (error) return `${SITE_SHORT[siteKey]}: 등록 실패 (${error.message})`
    await auditPortal(kind === 'test' ? 'test_rerun' : 'diagnose', { site_key: siteKey, job_id: data.id, ...params }, 'queued', actor)
    return `${SITE_SHORT[siteKey]}: 등록`
  }

  async function run(label, fn) {
    if (!sites.length) return alert('대상 사이트를 하나 이상 고르세요.')
    setBusy(true)
    try {
      const actor = await currentActor()
      const lines = await fn(actor)
      const note = (await pcOnline()) ? '개발 PC가 곧 시작합니다. 로그인이 필요하면 텔레그램으로 안내가 갑니다.' : '개발 PC가 오프라인입니다 — PC가 켜지면 실행됩니다.'
      alert(`${label}\n\n${lines.join('\n')}\n\n${note}`)
      onQueued()
    } catch (e) { alert(`${label} 실패\n${e.message}`) }
    setBusy(false)
  }

  const diagnose = () => run('진단 시작', async (actor) => {
    const out = []
    for (const k of sites) out.push(await enqueueOne('diagnose', k, {}, actor))
    return out
  })
  const testRerun = () => run('테스트 재실행', async (actor) => {
    const { data: t } = await supabase.from('scraping_site_configs').select('site_key, version').eq('status', 'testing').in('site_key', sites)
    const out = []
    for (const k of sites) {
      const v = t?.find((x) => x.site_key === k)
      out.push(v ? await enqueueOne('test', k, { version: v.version }, actor) : `${SITE_SHORT[k]}: 테스트 중인 버전 없음`)
    }
    return out
  })
  const checkNow = () => run('지금 점검', async (actor) => {
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0')
    const slot = `수동 ${p2(d.getMonth() + 1)}/${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`   // 텔레그램 [지금 점검]과 같은 형식
    const { data, error } = await supabase.from('ops_jobs').insert({ kind: 'scheduled_check', site_keys: sites, params: { slot, schedule_idx: null }, source: 'portal', requested_by: actor }).select('id').single()
    if (error) throw new Error(error.message)
    await auditPortal('check_now', { sites, job_id: data.id }, 'queued', actor)
    return [`${sitesText(sites)} 점검 등록 — 로그인한 사이트만 점검하고 결과를 한 번에 보고합니다.`]
  })

  return (
    <Section title="지시" note="고른 사이트에 대해 개발 PC에 작업을 보냅니다. 결과 보고는 텔레그램과 아래 작업 목록에 함께 남습니다. 같은 사이트의 같은 작업이 이미 대기·진행 중이면 새로 넣지 않습니다.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: 'var(--gray-500)' }}>대상 사이트</span>
          <SiteChecks value={sites} onChange={setSites} />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button style={styles.searchBtn} disabled={busy} onClick={checkNow}>지금 점검</button>
          <button style={styles.ghostBtn} disabled={busy} onClick={diagnose}>진단 시작</button>
          <button style={styles.ghostBtn} disabled={busy} onClick={testRerun}>테스트 재실행</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gray-500)', lineHeight: 1.6 }}>
          지금 점검: 정상 여부만 확인(이상이면 진단까지 진행) · 진단 시작: 조회 후 실패하면 AI가 원인·수정안 작성 · 테스트 재실행: 사이트 설정 탭의 "테스트" 버전으로 다시 조회
        </div>
      </div>
    </Section>
  )
}

// ── 작업 목록 ──
function JobList({ reloadKey }) {
  const [rows, setRows] = useState([])
  const [limit, setLimit] = useState(30)
  const [open, setOpen] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const { data, error: e } = await supabase.from('ops_jobs').select('*').neq('kind', 'rate_survey').order('created_at', { ascending: false }).limit(limit)
    if (e) setError(`조회 실패: ${e.message}`)
    else { setError(''); setRows(data || []) }
    setLoaded(true)
  }
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t) }, [limit, reloadKey])

  async function cancel(j) {
    if (!confirm(`${KIND_LABELS[j.kind] || j.kind} ${sitesText(j.site_keys)} 작업을 취소할까요?${j.status === 'queued' ? '' : '\n(진행 중이면 개발 PC가 다음 신호 때 멈춥니다.)'}`)) return
    const patch = j.status === 'queued'
      ? { status: 'cancelled', cancel_requested: true, finished_at: new Date().toISOString() }
      : { cancel_requested: true }
    const { error: e } = await supabase.from('ops_jobs').update(patch).eq('id', j.id).in('status', ACTIVE_STATUSES)
    if (e) return alert(`취소 실패: ${e.message}`)
    await auditPortal('cancel', { job_id: j.id }, j.status)
    load()
  }

  const col = { time: cell(120), kind: cell(64), sites: cell(80), src: cell(60), st: cell(96), prog: cell(0, { flex: '1 1 0' }), end: cell(120), act: cell(48, { textAlign: 'right', overflow: 'visible' }) }
  return (
    <Section title="작업 목록" note="15초마다 새로 고칩니다. 줄을 누르면 결과 보고(텔레그램으로 보낸 내용)를 펼쳐 봅니다.">
      {error && <div style={styles.errorBox}>{error}</div>}
      <div>
        <div>
          <div style={styles.tableHead}>
            <span style={col.time}>요청 시각</span><span style={col.kind}>종류</span><span style={col.sites}>사이트</span><span style={col.src}>요청 경로</span>
            <span style={col.st}>상태</span><span style={col.prog}>진행 단계 / 회차</span><span style={col.end}>끝난 시각</span><span style={col.act} />
          </div>
          {!loaded ? <div style={styles.empty}>불러오는 중…</div> : !rows.length ? <div style={styles.empty}>작업이 없습니다.</div> : rows.map((j) => {
            const [bg, fg] = STATUS_COLORS[j.status] || ['#F1F5F9', '#475569']
            const active = ACTIVE_STATUSES.includes(j.status)
            return (
              <Fragment key={j.id}>
                <div style={{ ...styles.tableRow, cursor: 'pointer', background: open === j.id ? 'var(--gray-50)' : undefined }} onClick={() => setOpen(open === j.id ? null : j.id)}>
                  <span style={col.time}>{fmt(j.created_at)}</span>
                  <span style={col.kind}>{KIND_LABELS[j.kind] || j.kind}</span>
                  <span style={col.sites}>{sitesText(j.site_keys)}</span>
                  <span style={col.src}>{SOURCE_LABELS[j.source] || j.source}</span>
                  <span style={col.st}><span style={{ ...styles.badge, background: bg, color: fg }}>{STATUS_LABELS[j.status] || j.status}{j.cancel_requested && active ? '(취소 요청)' : ''}</span></span>
                  <span style={{ ...col.prog, color: 'var(--gray-600)' }}>
                    {[j.progress, j.params?.slot ? `회차 ${j.params.slot.replace(/#\d+$/, '')}` : null, j.params?.version ? `버전 ${j.params.version}` : null].filter(Boolean).join(' · ') || '—'}
                  </span>
                  <span style={col.end}>{fmt(j.finished_at)}</span>
                  <span style={col.act}>{active && <button style={{ ...styles.pageBtn, color: 'var(--red-500)' }} onClick={(e) => { e.stopPropagation(); cancel(j) }}>취소</button>}</span>
                </div>
                {open === j.id && (
                  <div style={styles.detail}>
                    <div><span style={{ color: 'var(--gray-500)' }}>요청자 </span>{j.requested_by || '—'} · <span style={{ color: 'var(--gray-500)' }}>처리 PC </span>{j.agent_id || '—'} · <span style={{ color: 'var(--gray-500)' }}>시작 </span>{fmt(j.claimed_at)}</div>
                    {j.parent_job_id && <div><span style={{ color: 'var(--gray-500)' }}>이어진 작업 </span>{j.parent_job_id}</div>}
                    {j.report
                      ? <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: '6px 0 0', lineHeight: 1.6, color: 'var(--gray-800)' }}>{j.report}</pre>
                      : <div style={{ color: 'var(--gray-400)' }}>{active ? '아직 결과 보고가 없습니다.' : '결과 보고 없음'}</div>}
                  </div>
                )}
              </Fragment>
            )
          })}
        </div>
      </div>
      {loaded && rows.length >= limit && (
        <div style={{ textAlign: 'center', marginTop: 10 }}><button style={styles.ghostBtn} onClick={() => setLimit(limit + 30)}>더 보기</button></div>
      )}
    </Section>
  )
}

// ── 정기 점검 설정(결정 14) — 텔레그램 /점검시간은 일정 1개로 교체, 여러 일정은 여기서 ──
const emptySchedule = () => ({ days: [1, 2, 3, 4, 5], times: '09:30', sites: [...SITE_KEYS] })

function ScheduleSettings() {
  const [list, setList] = useState(null)
  const [wait, setWait] = useState('')
  const [aiMax, setAiMax] = useState('')
  const [meta, setMeta] = useState(null)
  const [saving, setSaving] = useState(false)

  async function load() {
    const { data } = await supabase.from('ops_settings').select('key, value, updated_at, updated_by').in('key', ['check_schedules', 'login_wait_minutes', 'ai_max_calls_per_diagnose'])
    const get = (k) => data?.find((r) => r.key === k)
    const sch = Array.isArray(get('check_schedules')?.value) ? get('check_schedules').value : []
    setList(sch.map((s) => ({ days: s.days || [], times: (s.times || []).join(', '), sites: s.sites || [] })))
    setWait(String(get('login_wait_minutes')?.value ?? 30))
    setAiMax(String(get('ai_max_calls_per_diagnose')?.value ?? 3))
    const latest = (data || []).filter((r) => r.updated_at).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
    setMeta(latest || null)
  }
  useEffect(() => { load() }, [])

  const setRow = (i, patch) => setList(list.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  async function save() {
    const schedules = []
    for (let i = 0; i < list.length; i++) {
      const r = list[i]
      const times = r.times.split(',').map((t) => t.trim()).filter(Boolean).map((t) => (/^\d:\d{2}$/.test(t) ? `0${t}` : t))
      if (!r.days.length) return alert(`일정 ${i + 1}: 요일을 하나 이상 고르세요.`)
      if (!times.length || times.some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return alert(`일정 ${i + 1}: 시각은 09:30처럼 적고, 여러 개는 쉼표로 구분하세요.`)
      if (!r.sites.length) return alert(`일정 ${i + 1}: 대상 사이트를 하나 이상 고르세요.`)
      schedules.push({ days: [...r.days].sort(), times: [...new Set(times)].sort(), sites: SITE_KEYS.filter((k) => r.sites.includes(k)) })
    }
    const w = Number(wait), a = Number(aiMax)
    if (!/^\d+$/.test(wait.trim()) || w < 5 || w > 180) return alert('로그인 대기 시간은 5~180분 사이 숫자로 적어 주세요.')
    if (!/^\d+$/.test(aiMax.trim()) || a < 0 || a > 10) return alert('AI 호출 상한은 0~10 사이 숫자로 적어 주세요. (0이면 AI 분석을 하지 않습니다)')
    if (!schedules.length && !confirm('일정이 없으면 정기 점검이 멈춥니다. 저장할까요?')) return

    setSaving(true)
    const actor = await currentActor()
    const at = new Date().toISOString()
    const { error } = await supabase.from('ops_settings').upsert([
      { key: 'check_schedules', value: schedules, updated_at: at, updated_by: actor },
      { key: 'login_wait_minutes', value: w, updated_at: at, updated_by: actor },
      { key: 'ai_max_calls_per_diagnose', value: a, updated_at: at, updated_by: actor },
    ], { onConflict: 'key' })
    setSaving(false)
    if (error) return alert(`저장 실패: ${error.message}`)
    await auditPortal('settings', { check_schedules: schedules, login_wait_minutes: w, ai_max_calls_per_diagnose: a }, 'ok', actor)
    alert('저장했습니다. 다음 점검 시각부터 적용됩니다.')
    load()
  }

  return (
    <Section title="정기 점검 설정" note="서버가 5분마다 점검 시각인지 확인해 개발 PC에 점검을 보냅니다(한국 시각). 그 시각에 PC가 꺼져 있으면 켜졌을 때 가장 최근 회차만 실행합니다. 텔레그램 /점검시간은 일정을 1개로 바꾸고, 여러 일정은 여기서 설정합니다.">
      {!list ? <div style={styles.empty}>불러오는 중…</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!list.length && <div style={{ fontSize: 13, color: 'var(--red-500)' }}>일정 없음 — 정기 점검이 꺼져 있습니다.</div>}
          {list.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: '10px 12px', border: '1px solid var(--gray-100)', borderRadius: 10, fontSize: 13 }}>
              <strong style={{ width: 52 }}>일정 {i + 1}</strong>
              <div style={{ display: 'flex', gap: 2 }}>
                {DAY_NAMES.map((d, di) => {
                  const n = di + 1, on = r.days.includes(n)
                  return (
                    <button key={d} type="button" onClick={() => setRow(i, { days: on ? r.days.filter((x) => x !== n) : [...r.days, n] })}
                      style={{ ...styles.pageBtn, padding: '4px 8px', ...(on ? { background: 'var(--blue-700)', color: 'white', borderColor: 'var(--blue-700)', fontWeight: 700 } : {}) }}>{d}</button>
                  )
                })}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: 'var(--gray-500)' }}>시각</span>
                <input id={`ops-sched-times-${i}`} style={{ ...styles.smallInput, width: 140 }} placeholder="09:30, 14:00" value={r.times} onChange={(e) => setRow(i, { times: e.target.value })} />
              </label>
              <SiteChecks value={r.sites} onChange={(v) => setRow(i, { sites: v })} />
              <button style={{ ...styles.pageBtn, color: 'var(--red-500)', marginLeft: 'auto' }} onClick={() => setList(list.filter((_, j) => j !== i))}>삭제</button>
            </div>
          ))}
          <div><button style={styles.ghostBtn} onClick={() => setList([...list, emptySchedule()])}>+ 일정 추가</button></div>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center', fontSize: 13, marginTop: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--gray-500)' }}>로그인 대기</span>
              <input id="ops-login-wait" style={{ ...styles.smallInput, width: 64 }} inputMode="numeric" value={wait} onChange={(e) => setWait(e.target.value.replace(/\D/g, ''))} />분
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--gray-500)' }}>진단 1건당 AI 호출 상한</span>
              <input id="ops-ai-max" style={{ ...styles.smallInput, width: 64 }} inputMode="numeric" value={aiMax} onChange={(e) => setAiMax(e.target.value.replace(/\D/g, ''))} />회
            </label>
            <button style={styles.searchBtn} disabled={saving} onClick={save}>저장</button>
            {meta?.updated_by && <span style={{ color: 'var(--gray-500)', fontSize: 12 }}>마지막 변경 {fmt(meta.updated_at)} · {meta.updated_by}</span>}
          </div>
        </div>
      )}
    </Section>
  )
}

// ── 감사 기록 ──
const ACTION_LABELS = {
  status: '/상태', failures: '/실패', diagnose: '진단 지시', test_rerun: '테스트 재실행', check_now: '지금 점검', cancel: '작업 취소', job_result: '작업 결과',
  mute: '알림 무시', 'request:activate': '전체 활성화 요청', 'request:rollback': '되돌리기 요청', 'request:stop': '적용 중단 요청',
  activate: '전체 활성화', rollback: '되돌리기', stop: '적용 중단', confirm: 'OTP 확인', replace_test: '테스트 버전 교체',
  check_schedules: '점검 일정 변경', login_wait_minutes: '로그인 대기 변경', settings: '운영 설정 저장', scheduled_check: '정기 점검 등록',
  telegram_enabled: '텔레그램 지시 켜기', telegram_disabled: '텔레그램 지시 끄기', rejected: '거부', error: '오류',
  claim: '작업 가져감', finish: '작업 종료', reconnect: 'PC 다시 연결', totp_enroll_confirm: 'OTP 등록 확인', submit_proposal: 'AI 수정안 등록', mark_test_passed: '테스트 통과 표시',
  totp_enroll_start: 'OTP 등록 시작', totp_enrolled: 'OTP 등록 완료', totp_enroll_failed: 'OTP 등록 실패',
  config_to_testing: '테스트로 올림', config_test_passed: '테스트 통과 표시', config_to_draft: '초안으로 내림', config_draft_deleted: '초안 삭제',
  rate_survey: '법정 기준값 조사', rate_manual: '기준값 직접 확인', rate_manual_clear: '직접 확인 취소',
}

function AuditLog() {
  const [rows, setRows] = useState([])
  const [source, setSource] = useState('')
  const [limit, setLimit] = useState(50)
  const [loaded, setLoaded] = useState(false)

  async function load() {
    let q = supabase.from('ops_audit_log').select('*').order('id', { ascending: false }).limit(limit)
    if (source) q = q.eq('source', source)
    const { data } = await q
    setRows(data || [])
    setLoaded(true)
  }
  useEffect(() => { load() }, [source, limit])

  const col = { time: cell(120), src: cell(60), actor: cell(150), act: cell(120), target: cell(0, { flex: '1 1 0', color: 'var(--gray-600)', whiteSpace: 'normal', wordBreak: 'break-all', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.5 }), res: cell(180) }
  return (
    <Section title="감사 기록" note="텔레그램·포탈·개발 PC·정기 점검이 한 지시와 결과를 모두 남깁니다. 칸에 마우스를 올리면 전체 내용이 보입니다.">
      <div style={styles.filters}>
        <select id="ops-audit-source" style={styles.select} value={source} onChange={(e) => { setSource(e.target.value); setLimit(50) }}>
          <option value="">전체 경로</option>
          {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button style={styles.ghostBtn} onClick={load}>새로 고침</button>
      </div>
      <div>
        <div>
          <div style={styles.tableHead}>
            <span style={col.time}>시각</span><span style={col.src}>경로</span><span style={col.actor}>요청자</span><span style={col.act}>동작</span><span style={col.target}>대상</span><span style={col.res}>결과</span>
          </div>
          {!loaded ? <div style={styles.empty}>불러오는 중…</div> : !rows.length ? <div style={styles.empty}>기록이 없습니다.</div> : rows.map((r) => {
            const target = r.target == null ? '—' : JSON.stringify(r.target)
            return (
              <div key={r.id} style={styles.tableRow}>
                <span style={col.time}>{fmt(r.at)}</span>
                <span style={col.src}>{SOURCE_LABELS[r.source] || r.source}</span>
                <span style={col.actor} title={r.actor || ''}>{r.actor || '—'}</span>
                <span style={col.act} title={r.action}>{ACTION_LABELS[r.action] || r.action}</span>
                <span style={col.target} title={target}>{target}</span>
                <span style={col.res} title={r.result || ''}>{r.result || '—'}</span>
              </div>
            )
          })}
        </div>
      </div>
      {loaded && rows.length >= limit && (
        <div style={{ textAlign: 'center', marginTop: 10 }}><button style={styles.ghostBtn} onClick={() => setLimit(limit + 50)}>더 보기</button></div>
      )}
    </Section>
  )
}

export default function ScrapingOps() {
  const [reloadKey, setReloadKey] = useState(0)
  // contain: inline-size — 표의 한 줄짜리 긴 글자(감사 기록 대상 JSON 등)가 본문 폭을 밀어 가로 스크롤바를 만들지 않게.
  // 본문(Layout main)은 flex 항목이라 내용의 최소 폭만큼 넓어지므로, 이 탭의 내용 폭이 바깥에 영향을 주지 않도록 막는다.
  return (
    <div style={{ contain: 'inline-size' }}>
      <AgentStatus />
      <OpsCommands onQueued={() => setReloadKey((k) => k + 1)} />
      <JobList reloadKey={reloadKey} />
      <ScheduleSettings />
      <TelegramSwitch />
      <OtpEnroll />
      <AuditLog />
    </div>
  )
}
