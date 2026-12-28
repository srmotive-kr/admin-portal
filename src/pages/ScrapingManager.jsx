import { useSearchParams } from 'react-router-dom'
import ScrapingFailures, { styles } from './ScrapingFailures'
import ScrapingConfigs from './ScrapingConfigs'
import ScrapingOps from './ScrapingOps'

// 자동조회 관리 — Smart HR+ 전용. 탭: 실패 현황 / 사이트 설정(2026-12-28 사용자 지시로 한 메뉴로 통합)
const TABS = [
  { key: 'failures', label: '실패 현황' },
  { key: 'configs', label: '사이트 설정' },
  { key: 'ops', label: '운영 작업' },
]

export default function ScrapingManager() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'failures'
  return (
    <div>
      <div style={styles.header}>
        <h1 style={styles.pageTitle}>자동조회 관리</h1>
      </div>
      <div style={tabStyles.bar}>
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setParams({ tab: t.key })} style={{ ...tabStyles.tab, ...(t.key === tab ? tabStyles.on : {}) }}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'failures' ? <ScrapingFailures /> : tab === 'configs' ? <ScrapingConfigs /> : <ScrapingOps />}
    </div>
  )
}

const tabStyles = {
  bar: { display: 'flex', gap: 4, borderBottom: '1px solid var(--gray-200)', marginBottom: 18 },
  tab: { padding: '9px 18px', border: 'none', borderBottom: '2px solid transparent', background: 'none', fontSize: 14, fontWeight: 600, color: 'var(--gray-500)', cursor: 'pointer', fontFamily: 'inherit', marginBottom: -1 },
  on: { color: 'var(--blue-700)', borderBottomColor: 'var(--blue-700)' },
}
