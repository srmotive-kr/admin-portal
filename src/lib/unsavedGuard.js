import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

// 저장하지 않고 화면을 나갈 때의 확인 창 — smart-hr-plus docs/법정기준값_시행시기별_자동조사_설계.md §5-1 (2026-12-29)
// 메뉴 이동·뒤로 가기는 확인 창, 창 닫기·새로고침은 브라우저 기본 확인 창(문구는 브라우저가 정함).
export const LEAVE_MSG = '저장하지 않은 변경사항이 있습니다. 이동하시겠습니까?'

let activeRef = null   // 지금 열려 있는 편집 화면의 dirtyRef

/** 화면 주소가 바뀌지 않는 이동(상품 전환, 로그아웃) 전에 부른다. 나가도 되면 true */
export function confirmLeave() {
  if (!activeRef?.current) return true
  if (!window.confirm(LEAVE_MSG)) return false
  activeRef.current = false
  return true
}

export function useUnsavedGuard(dirtyRef) {
  useEffect(() => {
    activeRef = dirtyRef
    const onUnload = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      if (activeRef === dirtyRef) activeRef = null
    }
  }, [dirtyRef])

  const blocker = useBlocker(({ currentLocation, nextLocation }) => !!dirtyRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (confirmLeave()) blocker.proceed()
    else blocker.reset()
  }, [blocker])
}
