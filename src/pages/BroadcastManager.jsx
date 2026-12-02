import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useProduct } from '../lib/ProductContext'

const SEVERITY_LABEL = { info: '일반', warning: '경고', critical: '긴급' }

// 상품별 "이동할 메뉴 키" 선택지 — 오타 방지를 위해 실제 각 앱 사이드바/탭 레지스트리에서
// 그대로 가져왔다(smart-hr-plus: src/components/Sidebar.jsx, smart-planner-plus:
// src/components/pages/client/clientTabRegistry.jsx, 2026-12-02 기준). 새 메뉴가 추가되면
// 이 목록도 같이 갱신해야 하므로, 목록에 없는 키를 써야 할 때를 대비해 "직접 입력"도 남겨둔다.
const MENU_OPTIONS = {
  'smart-hr-plus': [
    { group: '대시보드', items: [{ key: 'dh', label: '대시보드' }] },
    { group: '인사정보', items: [
      { key: 'hr', label: '채용정보' }, { key: 'pa', label: '인사발령' },
      { key: 'pr', label: '인사기록부' }, { key: 'oc', label: '조직도' },
      { key: 'cm2', label: '회사관리' }, { key: 'mw', label: '데이터 마법사' },
    ] },
    { group: '근태현황', items: [
      { key: 'ar', label: '출퇴근기록부' }, { key: 'wt', label: '근무내역' },
      { key: 'wc', label: '개인별근무현황' }, { key: 'lv', label: '휴가근태관리' },
      { key: 'wc2', label: '근무조건관리' }, { key: 'ws', label: '교대근무관리' },
      { key: 'amw', label: '근태 마법사' },
    ] },
    { group: '급여관리', items: [
      { key: 'pl', label: '급여내역' }, { key: 'pp', label: '개인별급여내역' },
      { key: 'pb', label: '상여금지급대장' }, { key: 'ts', label: '정산업무' },
      { key: 'rm', label: '퇴직급여관리' }, { key: 'pt', label: '급여이체파일 생성' },
    ] },
    { group: '부가기능', items: [
      { key: 'lc', label: '근로계약서' }, { key: 'cert', label: '증명서' },
    ] },
    { group: '환경설정', items: [
      { key: 'cm', label: '코드관리' }, { key: 'hm', label: '휴일관리' },
      { key: 'tf', label: '이체파일포맷 관리' },
    ] },
    { group: '시스템관리', items: [
      { key: 'bd', label: '기초데이터' }, { key: 'sm', label: '시스템관리' },
    ] },
  ],
  'smart-planner-plus': [
    { group: '고객정보', items: [{ key: 'info', label: '본인정보' }] },
    { group: '재무상태', items: [
      { key: 'assets', label: '자산/부채' }, { key: 'incomes', label: '수입/지출' },
    ] },
    { group: '재무목표', items: [
      { key: 'goalRetire', label: '은퇴설계' }, { key: 'goalEdu', label: '교육목표' },
      { key: 'goalHou', label: '주택마련목표' }, { key: 'goalWed', label: '결혼목표' },
      { key: 'goalOth', label: '기타목표' }, { key: 'results', label: '계산결과' },
    ] },
    { group: '리모델링', items: [
      { key: 'remodelIncomeExpense', label: '수입/지출 리모델링' },
      { key: 'remodelGoalRetire', label: '재무목표 리모델링 > 은퇴목표' },
      { key: 'remodelGoalEdu', label: '재무목표 리모델링 > 교육목표' },
      { key: 'remodelGoalHou', label: '재무목표 리모델링 > 주택마련목표' },
      { key: 'remodelGoalWed', label: '재무목표 리모델링 > 결혼목표' },
      { key: 'remodelGoalOth', label: '재무목표 리모델링 > 기타목표' },
      { key: 'assetGoalMatrix', label: '자산 리모델링 > 재무목표별 조정' },
      { key: 'savingsTerm', label: '자산 리모델링 > 저축기간별 조정' },
      { key: 'deathRisk', label: '보장 리모델링 > 사망위험 분석/설계' },
      { key: 'protectAsset', label: '보장 리모델링 > 보장자산 분석/설계' },
      { key: 'timeSeries', label: '시계열 분석 > 자산 추이 분석' },
      { key: 'cashflow', label: '시계열 분석 > 현금흐름 분석' },
      { key: 'compare', label: '생애재무설계 비교' },
    ] },
    { group: '고객관리', items: [
      { key: 'card', label: '고객관리카드' }, { key: 'schedule', label: '일정관리' },
      { key: 'consultation', label: '상담일지' }, { key: 'planHistory', label: '재무설계이력' },
      { key: 'contracts', label: '계약현황' },
    ] },
    { group: '환경설정', items: [
      { key: 'envDefaults', label: '기본값관리' }, { key: 'envRatio', label: '기준관리' },
      { key: 'envRp', label: 'RP스크립트관리' }, { key: 'envSystem', label: '시스템관리' },
    ] },
    { group: '간편설계', items: [{ key: 'simple', label: '간편설계' }] },
  ],
}
const CUSTOM_MENU_VALUE = '__custom__'
const SEVERITY_COLOR = {
  info:     { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE' },
  warning:  { bg: '#FFFBEB', color: '#D97706', border: '#FDE68A' },
  critical: { bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' },
}

const t = {
  h1: { fontSize: 22, fontWeight: 700, color: '#0F172A', marginBottom: 4 },
  sub: { fontSize: 13, color: '#64748B', marginBottom: 28 },
  card: {
    background: '#fff', border: '1px solid #E2E8F0',
    borderRadius: 10, padding: 20, marginBottom: 20,
  },
  label: { fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 6, display: 'block' },
  input: {
    width: '100%', padding: '8px 10px', borderRadius: 6,
    border: '1px solid #CBD5E1', fontSize: 13, fontFamily: 'inherit',
    outline: 'none', boxSizing: 'border-box',
  },
  textarea: {
    width: '100%', padding: '8px 10px', borderRadius: 6,
    border: '1px solid #CBD5E1', fontSize: 13, fontFamily: 'inherit',
    outline: 'none', boxSizing: 'border-box', resize: 'vertical', minHeight: 80,
  },
  row: { display: 'flex', gap: 12, marginBottom: 14 },
  col: { flex: 1 },
  select: {
    width: '100%', padding: '8px 10px', borderRadius: 6,
    border: '1px solid #CBD5E1', fontSize: 13, fontFamily: 'inherit',
    background: '#fff', outline: 'none', cursor: 'pointer',
  },
  btn: (color) => ({
    padding: '8px 18px', borderRadius: 7, border: 'none',
    background: color || '#1D4ED8', color: '#fff',
    fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
  }),
  msgRow: (sev) => ({
    padding: '12px 16px', borderRadius: 8, marginBottom: 8,
    border: `1px solid ${SEVERITY_COLOR[sev]?.border || '#E2E8F0'}`,
    background: SEVERITY_COLOR[sev]?.bg || '#F8FAFC',
    display: 'flex', alignItems: 'flex-start', gap: 12,
  }),
  badge: (sev) => ({
    display: 'inline-block', padding: '2px 8px', borderRadius: 12,
    fontSize: 11, fontWeight: 700, flexShrink: 0, marginTop: 2,
    background: SEVERITY_COLOR[sev]?.bg || '#F1F5F9',
    color: SEVERITY_COLOR[sev]?.color || '#475569',
    border: `1px solid ${SEVERITY_COLOR[sev]?.border || '#E2E8F0'}`,
  }),
  msgBody: { flex: 1 },
  msgTitle: { fontSize: 13, fontWeight: 700, color: '#0F172A', marginBottom: 3, cursor: 'pointer' },
  msgText: { fontSize: 12, color: '#475569', lineHeight: 1.5 },
  msgMeta: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
  statusBadge: (expired) => ({
    display: 'inline-block', padding: '2px 8px', borderRadius: 12,
    fontSize: 11, fontWeight: 700, flexShrink: 0, marginTop: 2,
    background: expired ? '#F1F5F9' : '#F0FDF4',
    color: expired ? '#64748B' : '#16A34A',
    border: `1px solid ${expired ? '#E2E8F0' : '#BBF7D0'}`,
  }),
  expireBtn: (disabled) => ({
    background: 'none', border: '1px solid #E2E8F0', borderRadius: 6,
    cursor: disabled ? 'default' : 'pointer', color: disabled ? '#CBD5E1' : '#D97706',
    fontSize: 11, padding: '4px 8px', flexShrink: 0, fontFamily: 'inherit',
  }),
  editBtn: {
    background: 'none', border: '1px solid #E2E8F0', borderRadius: 6,
    cursor: 'pointer', color: '#1D4ED8',
    fontSize: 11, padding: '4px 8px', flexShrink: 0, fontFamily: 'inherit',
  },
  err: { color: '#DC2626', fontSize: 12, marginTop: 6 },
  ok: { color: '#16A34A', fontSize: 12, marginTop: 6 },
  hint: { fontSize: 11, color: '#94A3B8', marginTop: 3, lineHeight: 1.4 },
}

const EMPTY_FORM = {
  title: '', body: '', severity: 'info',
  require_ack: false, action_label: '', action_menu: '', expires_at: '',
}

// 상품별 물리적으로 분리된 테이블 — product_code 컬럼으로 필터링하는 공유 테이블 방식은
// 필터 누락 시 다른 상품 공지가 그대로 노출될 위험이 있어(멀티프로덕트_완전분리_가이드라인.md),
// 테이블 자체를 상품별로 나눠 섞일 가능성을 원천 차단한다.
function broadcastTable(productCode) {
  return `broadcast_messages_${(productCode || '').replace(/-/g, '_')}`
}

export default function BroadcastManager() {
  const { productCode } = useProduct()
  const [messages, setMessages] = useState([])
  const [loading, setLoading]   = useState(true)
  const [form, setForm]         = useState(EMPTY_FORM)
  const [saving, setSaving]     = useState(false)
  const [err, setErr]           = useState('')
  const [ok, setOk]             = useState('')
  const [expandedId, setExpandedId] = useState(null)
  const [editingId, setEditingId]   = useState(null)
  const [menuCustom, setMenuCustom] = useState(false) // "직접 입력" 모드 토글

  useEffect(() => { fetchMessages() }, [productCode])

  async function fetchMessages() {
    setLoading(true)
    if (!productCode) { setMessages([]); setLoading(false); return }
    const { data } = await supabase
      .from(broadcastTable(productCode))
      .select('*')
      .order('created_at', { ascending: false })
    setMessages(data || [])
    setLoading(false)
  }

  async function handleSend() {
    if (!productCode) return
    if (!form.title.trim()) return setErr('제목을 입력하세요.')
    if (!form.body.trim())  return setErr('내용을 입력하세요.')
    setErr(''); setOk(''); setSaving(true)
    const payload = {
      title:       form.title.trim(),
      body:        form.body.trim(),
      severity:    form.severity,
      require_ack: form.require_ack,
      action_label: form.action_label.trim() || null,
      action_menu:  form.action_menu.trim()  || null,
      expires_at:  form.expires_at || null,
    }
    const { error } = editingId
      ? await supabase.from(broadcastTable(productCode)).update(payload).eq('id', editingId)
      : await supabase.from(broadcastTable(productCode)).insert(payload)
    setSaving(false)
    if (error) return setErr(error.message)
    setOk(editingId ? '공지 수정 완료' : '공지 전송 완료')
    setForm(EMPTY_FORM)
    setEditingId(null)
    setMenuCustom(false)
    fetchMessages()
  }

  // 등록된 공지의 제목/내용/심각도 등을 고치는 용도 — 위 등록 폼을 그대로 재사용하고,
  // 저장 시 insert 대신 update로 분기한다(handleSend). 만료 여부와는 무관하게 언제든 가능.
  function handleEditClick(m) {
    setErr(''); setOk('')
    setEditingId(m.id)
    setExpandedId(null)
    setForm({
      title: m.title || '',
      body: m.body || '',
      severity: m.severity || 'info',
      require_ack: !!m.require_ack,
      action_label: m.action_label || '',
      action_menu: m.action_menu || '',
      expires_at: m.expires_at ? m.expires_at.slice(0, 10) : '',
    })
    const known = (MENU_OPTIONS[productCode] || []).flatMap(g => g.items.map(i => i.key))
    setMenuCustom(!!m.action_menu && !known.includes(m.action_menu))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleCancelEdit() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setMenuCustom(false)
    setErr(''); setOk('')
  }

  // 삭제가 아니라 만료 처리 — 행은 그대로 남기고 expires_at만 현재 시각으로 당겨서
  // 앱 쪽 조회 쿼리(expires_at.gt.now)에서 자연스럽게 빠지게 한다. 이미 읽은 사용자의
  // 로컬 공지 목록에서도 다음 조회 시 사라진다.
  async function handleExpire(id) {
    if (!productCode) return
    if (!confirm('이 공지를 지금 만료 처리하시겠습니까? (삭제되지 않고 더 이상 노출만 되지 않습니다)')) return
    const nowIso = new Date().toISOString()
    const { error } = await supabase.from(broadcastTable(productCode)).update({ expires_at: nowIso }).eq('id', id)
    if (error) return setErr(error.message)
    setMessages(prev => prev.map(m => m.id === id ? { ...m, expires_at: nowIso } : m))
  }

  function isExpired(m) {
    return !!m.expires_at && new Date(m.expires_at) <= new Date()
  }

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }))

  return (
    <div>
      <div style={t.h1}>공지 관리</div>
      <div style={t.sub}>앱 사용자(고객)에게 공지를 전달합니다. 앱 로그인 시 자동으로 표시됩니다.</div>

      {/* 등록/수정 폼 — editingId가 있으면 수정 모드로 전환되어 같은 폼을 재사용한다 */}
      <div style={t.card}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#1E293B', marginBottom: 16 }}>
          {editingId ? '공지 수정' : '새 공지 등록'}
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={t.label}>제목</label>
          <input style={t.input} value={form.title} onChange={set('title')} placeholder="공지 제목" />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={t.label}>내용</label>
          <textarea style={t.textarea} value={form.body} onChange={set('body')} placeholder="공지 내용" />
        </div>

        <div style={t.row}>
          <div style={t.col}>
            <label style={t.label}>심각도</label>
            <select style={t.select} value={form.severity} onChange={set('severity')}>
              <option value="info">일반 (벨 드롭다운)</option>
              <option value="warning">경고 (상단 배너)</option>
              <option value="critical">긴급 (차단 모달)</option>
            </select>
          </div>
          <div style={t.col}>
            <label style={t.label}>만료일 (없으면 영구)</label>
            <input type="date" style={t.input} value={form.expires_at} onChange={set('expires_at')} />
          </div>
        </div>

        {form.severity === 'critical' && (
          <div style={t.row}>
            <div style={t.col}>
              <label style={t.label}>조치 버튼 텍스트 (선택)</label>
              <input style={t.input} value={form.action_label} onChange={set('action_label')} placeholder="예: 보험료 정산으로 이동" />
            </div>
            <div style={t.col}>
              <label style={t.label}>이동할 메뉴 (선택)</label>
              {!menuCustom ? (
                <select
                  style={t.select}
                  value={form.action_menu || ''}
                  onChange={(e) => {
                    if (e.target.value === CUSTOM_MENU_VALUE) {
                      setMenuCustom(true)
                      setForm(f => ({ ...f, action_menu: '' }))
                    } else {
                      setForm(f => ({ ...f, action_menu: e.target.value }))
                    }
                  }}
                >
                  <option value="">선택 안 함</option>
                  {(MENU_OPTIONS[productCode] || []).map(g => (
                    <optgroup key={g.group} label={g.group}>
                      {g.items.map(i => (
                        <option key={i.key} value={i.key}>{i.label} ({i.key})</option>
                      ))}
                    </optgroup>
                  ))}
                  <option value={CUSTOM_MENU_VALUE}>기타 (직접 입력)...</option>
                </select>
              ) : (
                <>
                  <input
                    style={t.input} value={form.action_menu} onChange={set('action_menu')}
                    placeholder="메뉴 키 직접 입력 (예: ts)"
                  />
                  <div style={t.hint}>
                    목록에 없는 새 메뉴일 때만 사용하세요.{' '}
                    <a href="#" onClick={(e) => { e.preventDefault(); setMenuCustom(false); setForm(f => ({ ...f, action_menu: '' })) }}>
                      목록에서 선택
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button style={t.btn()} onClick={handleSend} disabled={saving}>
            {saving ? '저장 중...' : (editingId ? '수정 저장' : '공지 전송')}
          </button>
          {editingId && (
            <button style={t.btn('#94A3B8')} onClick={handleCancelEdit} disabled={saving}>취소</button>
          )}
        </div>
        {err && <div style={t.err}>{err}</div>}
        {ok  && <div style={t.ok}>{ok}</div>}
      </div>

      {/* 공지 목록 — 만료된 것도 상태 표시와 함께 계속 남아있다(삭제 없음) */}
      <div style={t.card}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#1E293B', marginBottom: 12 }}>
          공지 목록 ({messages.length})
        </div>
        {loading && <div style={{ fontSize: 13, color: '#94A3B8' }}>불러오는 중...</div>}
        {!loading && messages.length === 0 && (
          <div style={{ fontSize: 13, color: '#94A3B8' }}>등록된 공지가 없습니다.</div>
        )}
        {messages.map(m => {
          const expired = isExpired(m)
          const open = expandedId === m.id
          return (
            <div key={m.id} style={t.msgRow(m.severity)}>
              <span style={t.badge(m.severity)}>{SEVERITY_LABEL[m.severity] || m.severity}</span>
              <div style={t.msgBody}>
                <div style={t.msgTitle} onClick={() => setExpandedId(open ? null : m.id)}>
                  {open ? '▾ ' : '▸ '}{m.title}
                </div>
                {open && <div style={t.msgText}>{m.body}</div>}
                {open && m.action_label && <div style={{ ...t.msgMeta, color: '#6366F1' }}>버튼: {m.action_label} → {m.action_menu}</div>}
                <div style={t.msgMeta}>
                  {new Date(m.created_at).toLocaleString('ko-KR')}
                  {m.expires_at && ` · 만료: ${new Date(m.expires_at).toLocaleString('ko-KR')}`}
                </div>
              </div>
              <span style={t.statusBadge(expired)}>{expired ? '만료됨' : '활성'}</span>
              <button style={t.editBtn} onClick={() => handleEditClick(m)} title="제목/내용/심각도 등 수정">
                수정
              </button>
              <button
                style={t.expireBtn(expired)}
                onClick={() => handleExpire(m.id)}
                disabled={expired}
                title={expired ? '이미 만료됨' : '지금 만료 처리'}
              >
                만료
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
