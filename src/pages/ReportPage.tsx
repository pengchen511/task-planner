import { useState, useMemo } from 'react'
import {
  TrendingUp, Users, FolderKanban, Clock,
  ChevronDown, ChevronRight, CheckCircle2,
  Circle, PlayCircle, AlertCircle, BarChart3,
} from 'lucide-react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { cn } from '@/utils/cn'
import { useTaskStore } from '@/store/taskStore'
import type { Task, Priority, TaskStatus, GroupedSummary } from '@/types'

// ============================================================
// 常量
// ============================================================
const PRIORITY_DOT: Record<Priority, string> = {
  high: 'text-red-500',
  medium: 'text-yellow-500',
  low: 'text-green-500',
}

const STATUS_ICON: Record<TaskStatus, React.ReactNode> = {
  todo: <Circle className="h-3.5 w-3.5 text-muted-foreground" />,
  in_progress: <PlayCircle className="h-3.5 w-3.5 text-blue-500" />,
  done: <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />,
}

const TIME_PRESETS = [
  { key: 'week', label: '本周' },
  { key: 'month', label: '本月' },
  { key: 'quarter', label: '本季度' },
  { key: 'year', label: '本年度' },
  { key: 'custom', label: '自定义' },
]

// ============================================================
// 工具函数
// ============================================================
function getRangeDates(preset: string, customStart?: string, customEnd?: string): { start: string; end: string } {
  const now = new Date()
  const today = now.toISOString().slice(0, 10)

  if (preset === 'custom' && customStart && customEnd) {
    return { start: customStart, end: customEnd }
  }

  switch (preset) {
    case 'week': {
      const d = new Date(now)
      d.setDate(d.getDate() - d.getDay() + 1) // 周一
      return { start: d.toISOString().slice(0, 10), end: today }
    }
    case 'month': {
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
      return { start, end: today }
    }
    case 'quarter': {
      const q = Math.floor(now.getMonth() / 3)
      const start = `${now.getFullYear()}-${String(q * 3 + 1).padStart(2, '0')}-01`
      return { start, end: today }
    }
    case 'year': {
      const start = `${now.getFullYear()}-01-01`
      return { start, end: today }
    }
    default:
      return { start: today, end: today }
  }
}

/** 按日期范围筛选任务 */
function filterByDateRange(tasks: Task[], start: string, end: string): Task[] {
  return tasks.filter((t) => {
    const d = t.createdAt.slice(0, 10)
    return d >= start && d <= end
  })
}

/** 汇总分组 */
function groupBy(tasks: Task[], key: 'project' | 'assignee'): GroupedSummary[] {
  const map = new Map<string, Task[]>()
  for (const t of tasks) {
    const k = t[key] || '未分类'
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(t)
  }
  return [...map.entries()]
    .map(([name, list]) => ({
      name,
      total: list.length,
      todo: list.filter((t) => t.status !== 'done').length,
      tasks: list,
    }))
    .sort((a, b) => b.total - a.total)
}

/** 为 Recharts 生成每日趋势数据 */
function buildTrendData(tasks: Task[], start: string, end: string) {
  const days: Record<string, { date: string; 新增: number; 完成: number }> = {}
  // 初始化日期范围
  let cur = new Date(start)
  const endD = new Date(end)
  while (cur <= endD) {
    const ds = cur.toISOString().slice(0, 10)
    days[ds] = { date: ds.slice(5), 新增: 0, 完成: 0 }
    cur.setDate(cur.getDate() + 1)
  }
  for (const t of tasks) {
    const cd = t.createdAt.slice(0, 10)
    if (days[cd]) days[cd].新增++
    if (t.status === 'done' && t.completedAt) {
      const dd = t.completedAt.slice(0, 10)
      if (days[dd]) days[dd].完成++
    }
  }
  return Object.values(days)
}

// ============================================================
// 子组件：进度条
// ============================================================
function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-green-500 rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
    </div>
  )
}

// ============================================================
// 主页面
// ============================================================
export default function ReportPage() {
  const { tasks } = useTaskStore()
  const [activeTab, setActiveTab] = useState('project')

  // ---- Tab 3 时间维度状态 ----
  const [timePreset, setTimePreset] = useState('month')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const range = useMemo(
    () => getRangeDates(timePreset, customStart, customEnd),
    [timePreset, customStart, customEnd],
  )

  // ---- 计算数据 ----
  const projectGroups = useMemo(() => groupBy(tasks, 'project'), [tasks])
  const assigneeGroups = useMemo(() => groupBy(tasks, 'assignee'), [tasks])

  const timeFiltered = useMemo(
    () => filterByDateRange(tasks, range.start, range.end),
    [tasks, range.start, range.end],
  )
  const timeStats = useMemo(() => {
    const done = timeFiltered.filter((t) => t.status === 'done').length
    const undone = timeFiltered.filter((t) => t.status !== 'done').length
    const overdue = timeFiltered.filter(
      (t) => t.status !== 'done' && t.dueDate && t.dueDate !== '待确认' && t.dueDate < range.end,
    ).length
    return { done, undone, overdue, total: timeFiltered.length }
  }, [timeFiltered, range.end])

  const trendData = useMemo(
    () => buildTrendData(timeFiltered, range.start, range.end),
    [timeFiltered, range.start, range.end],
  )

  // ============================================================
  // 渲染
  // ============================================================
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex items-center gap-3 mb-2">
        <BarChart3 className="h-5 w-5" />
        <h2 className="text-lg font-bold">汇总与报表</h2>
        <Badge variant="secondary" className="ml-2">{tasks.length} 条任务</Badge>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="project">
            <FolderKanban className="h-4 w-4 mr-1.5" />按项目汇总
          </TabsTrigger>
          <TabsTrigger value="assignee">
            <Users className="h-4 w-4 mr-1.5" />按负责人汇总
          </TabsTrigger>
          <TabsTrigger value="time">
            <TrendingUp className="h-4 w-4 mr-1.5" />时间维度
          </TabsTrigger>
        </TabsList>

        {/* ===== Tab 1: 按项目汇总 ===== */}
        <TabsContent value="project">
          {projectGroups.length === 0 ? (
            <EmptyState icon={<FolderKanban />} text="暂无项目数据" hint="导入任务并为任务分配项目后将显示在此处" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
              {projectGroups.map((g) => (
                <GroupCard key={g.name} group={g} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* ===== Tab 2: 按负责人汇总 ===== */}
        <TabsContent value="assignee">
          {assigneeGroups.length === 0 ? (
            <EmptyState icon={<Users />} text="暂无负责人数据" hint="导入任务并为任务分配负责人后将显示在此处" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
              {assigneeGroups.map((g) => (
                <GroupCard key={g.name} group={g} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* ===== Tab 3: 时间维度 ===== */}
        <TabsContent value="time">
          {/* 时间选择 */}
          <div className="flex items-center gap-2 mt-2 mb-4 flex-wrap">
            {TIME_PRESETS.map((p) => (
              <Button
                key={p.key}
                size="sm"
                variant={timePreset === p.key ? 'default' : 'outline'}
                onClick={() => setTimePreset(p.key)}
              >
                {p.label}
              </Button>
            ))}
            {timePreset === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                />
                <span className="text-xs text-muted-foreground">至</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                />
              </div>
            )}
            <span className="text-xs text-muted-foreground ml-2">
              {range.start} ~ {range.end}
            </span>
          </div>

          {/* 时段统计卡片 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <StatCard label="时段任务" value={timeStats.total} color="border-l-blue-500" />
            <StatCard label="已完成" value={timeStats.done} color="border-l-green-500" />
            <StatCard label="未完成" value={timeStats.undone} color="border-l-yellow-500" />
            <StatCard label="逾期" value={timeStats.overdue} color="border-l-red-500" />
          </div>

          {/* 折线图 */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                任务完成趋势
              </CardTitle>
            </CardHeader>
            <CardContent>
              {trendData.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">该时段暂无数据</p>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="新增"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="完成"
                      stroke="#22c55e"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* 已完成任务列表 */}
          {timeStats.done > 0 && (
            <Card className="mt-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  已完成任务（{timeStats.done} 条）
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 max-h-60 overflow-y-auto">
                  {timeFiltered
                    .filter((t) => t.status === 'done')
                    .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))
                    .map((t) => (
                      <div key={t.id} className="flex items-center gap-2 text-sm py-1.5 px-2 rounded hover:bg-muted/50">
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
                        <span className="flex-1 truncate">{t.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {t.assignee}
                        </span>
                        {t.project && (
                          <Badge variant="secondary" className="text-xs">{t.project}</Badge>
                        )}
                        <span className="text-xs text-muted-foreground w-16 text-right">
                          {t.completedAt ? t.completedAt.slice(0, 10) : '-'}
                        </span>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ============================================================
// 子组件：分组卡片
// ============================================================
function GroupCard({ group }: { group: GroupedSummary }) {
  const [expanded, setExpanded] = useState(false)
  const done = group.total - group.todo
  const inProgress = group.tasks.filter((t) => t.status === 'in_progress').length
  const overdue = group.tasks.filter(
    (t) => t.status !== 'done' && t.dueDate && t.dueDate !== '待确认' && t.dueDate < new Date().toISOString().slice(0, 10),
  ).length

  return (
    <Card className="hover:shadow-sm transition-shadow">
      <CardHeader className="pb-2 cursor-pointer" onClick={() => setExpanded(!expanded)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            <CardTitle className="text-sm font-medium">{group.name}</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {overdue > 0 && (
              <Badge className="text-xs bg-red-100 text-red-700 border-red-200">
                <AlertCircle className="h-3 w-3 mr-0.5" />{overdue} 超期
              </Badge>
            )}
            <Badge variant="secondary" className="text-xs">{done}/{group.total} 完成</Badge>
          </div>
        </div>
        <ProgressBar done={done} total={group.total} />
        <div className="flex gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-green-500" />{done} 已完成</span>
          <span className="flex items-center gap-1"><PlayCircle className="h-3 w-3 text-blue-500" />{inProgress} 进行中</span>
          <span className="flex items-center gap-1"><Circle className="h-3 w-3" />{group.todo} 待办</span>
        </div>
      </CardHeader>

      {/* 展开详情 */}
      {expanded && (
        <CardContent className="pt-0">
          <div className="border-t pt-2 space-y-1 max-h-80 overflow-y-auto">
            {group.tasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">无任务</p>
            ) : (
              group.tasks
                .sort((a, b) => {
                  const p = { high: 0, medium: 1, low: 2 }
                  return p[a.priority] - p[b.priority]
                })
                .map((task) => (
                  <div key={task.id} className="flex items-center gap-2 text-sm py-1 px-2 rounded hover:bg-muted/50">
                    {STATUS_ICON[task.status]}
                    <span className={cn('flex-1 truncate', task.status === 'done' && 'line-through text-muted-foreground')}>
                      {task.title}
                    </span>
                    <span className={cn('text-xs', PRIORITY_DOT[task.priority])}>●</span>
                    {task.dueDate && task.dueDate !== '待确认' && (
                      <span className={cn(
                        'text-xs',
                        task.status !== 'done' && task.dueDate < new Date().toISOString().slice(0, 10)
                          ? 'text-red-500 font-medium'
                          : 'text-muted-foreground',
                      )}>
                        {task.dueDate.slice(5)}
                      </span>
                    )}
                  </div>
                ))
            )}
          </div>
        </CardContent>
      )}
    </Card>
  )
}

// ============================================================
// 子组件：统计卡片
// ============================================================
function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={cn('bg-card border rounded-lg p-3 border-l-4', color)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  )
}

// ============================================================
// 子组件：空状态
// ============================================================
function EmptyState({ icon, text, hint }: { icon: React.ReactNode; text: string; hint: string }) {
  return (
    <div className="py-16 text-center text-muted-foreground mt-2 border rounded-lg bg-muted/20">
      <div className="mb-3 flex justify-center opacity-30">{icon}</div>
      <p className="text-sm">{text}</p>
      <p className="text-xs mt-1">{hint}</p>
    </div>
  )
}
