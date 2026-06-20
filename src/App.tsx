import { useState, useCallback, lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import GlobalSearch from '@/components/GlobalSearch'
import Sidebar from '@/components/Sidebar'

// 页面懒加载（减少首屏 bundle 体积）
const ImportPage = lazy(() => import('@/pages/ImportPage'))
const KanbanPage = lazy(() => import('@/pages/KanbanPage'))
const DailyUpdatePage = lazy(() => import('@/pages/DailyUpdatePage'))
const ReportPage = lazy(() => import('@/pages/ReportPage'))
const BriefingPage = lazy(() => import('@/pages/BriefingPage'))

type Page = 'import' | 'kanban' | 'daily' | 'report' | 'briefing'

function PageLoader() {
  return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  )
}

export default function App() {
  const [page, setPage] = useState<Page>('import')

  const handleNavigate = useCallback((key: string) => {
    setPage(key as Page)
  }, [])

  const handleNavigateToTask = useCallback((_taskId: string) => {
    setPage('kanban')
  }, [])

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      {/* 侧边栏 */}
      <Sidebar currentPage={page} onNavigate={handleNavigate} />

      {/* 主区域 */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 顶部栏 */}
        <header className="border-b px-4 py-2 flex items-center justify-between shrink-0">
          <p className="text-xs text-muted-foreground">
            聊天记录 → 任务提取 → 工作规划 → 进度跟踪
          </p>
          <GlobalSearch onNavigateToTask={handleNavigateToTask} />
        </header>

        {/* 页面内容 */}
        <main className="flex-1 overflow-y-auto">
          <Suspense fallback={<PageLoader />}>
            {page === 'import' && <ImportPage />}
            {page === 'kanban' && <KanbanPage />}
            {page === 'daily' && <DailyUpdatePage />}
            {page === 'report' && <ReportPage />}
            {page === 'briefing' && <BriefingPage />}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
