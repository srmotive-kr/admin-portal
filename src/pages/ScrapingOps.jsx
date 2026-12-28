import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabaseClient'
import { styles } from './ScrapingFailures'

// 자동조회 관리 > 운영 작업 — smart-hr-plus docs/지능화_자동화_로드맵_검토.md §7.8.10.7 (2026-12-28)
// 4단계 범위: 개발 PC 상태, OTP 앱 등록(결정 17), 텔레그램 지시 켜기/끄기.
// 작업 목록·지시 버튼·정기 점검 설정·감사 기록은 6단계에서 이 탭에 추가.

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
  async function load() {
    const { data } = await supabase.from('ops_agent_status').select('*').order('last_seen_at', { ascending: false }).limit(1).maybeSingle()
    setRow(data || null)
    setLoaded(true)
  }
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t) }, [])
  const online = row && Date.now() - new Date(row.last_seen_at).getTime() < OFFLINE_MS
  return (
    <Section title="개발 PC" note="개발 PC 운영 프로그램이 30초마다 보내는 신호 기준. 2분 넘게 신호가 없으면 오프라인 — 그동안 지시는 대기열에 남았다가 PC가 켜지면 실행됩니다.">
      {!loaded ? <div style={styles.empty}>불러오는 중…</div> : (
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 13 }}>
          <div><span style={{ color: 'var(--gray-500)' }}>상태 </span><strong style={{ color: online ? '#15803D' : 'var(--red-500)' }}>{online ? '● 온라인' : '● 오프라인'}</strong></div>
          <div><span style={{ color: 'var(--gray-500)' }}>마지막 신호 </span>{fmt(row?.last_seen_at)}</div>
          <div><span style={{ color: 'var(--gray-500)' }}>프로그램 </span>{row?.agent_version || '—'}</div>
          <div><span style={{ color: 'var(--gray-500)' }}>로그인된 사이트 </span>{row?.logged_in_sites?.length ? row.logged_in_sites.join(', ') : '없음'}</div>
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
    const { data: { user } } = await supabase.auth.getUser()
    const actor = user?.email || null
    const { error } = await supabase.from('ops_settings').upsert({ key: 'telegram_commands_enabled', value: next, updated_at: new Date().toISOString(), updated_by: actor }, { onConflict: 'key' })
    if (error) return alert(`변경 실패: ${error.message}`)
    await supabase.from('ops_audit_log').insert({ source: 'portal', actor, action: next ? 'telegram_enabled' : 'telegram_disabled', result: 'ok' })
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

export default function ScrapingOps() {
  return (
    <div>
      <AgentStatus />
      <OtpEnroll />
      <TelegramSwitch />
    </div>
  )
}
