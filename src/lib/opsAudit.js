import { supabase } from './supabaseClient'

// 운영 감사 기록(ops_audit_log) — 포탈에서 한 지시·설정 변경을 남긴다(RLS: source='portal'만 추가 가능).
// 기록 실패는 본 작업을 막지 않는다(이미 반영된 변경을 되돌릴 수 없으므로) — 콘솔에만 남김.
export async function currentActor() {
  const { data: { user } } = await supabase.auth.getUser()
  return user?.email || null
}

export async function auditPortal(action, target = null, result = 'ok', actor) {
  try {
    const who = actor === undefined ? await currentActor() : actor
    const { error } = await supabase.from('ops_audit_log').insert({ source: 'portal', actor: who, action, target, result })
    if (error) console.error('[ops audit]', error.message)
  } catch (e) {
    console.error('[ops audit]', e)
  }
}
