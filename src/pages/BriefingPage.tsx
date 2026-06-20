import { useState, useMemo, useCallback } from 'react'
import { Copy, Download, FileText, Check, RefreshCw, Calendar } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { cn } from '@/utils/cn'
import { useTaskStore } from '@/store/taskStore'
import type { Task, TaskStatus } from '@/types'

// ============================================================
// 常量
// ============================================================
const BRIEF_TYPES = [
  { key: 'daily', label: '日报', icon: '📋' },
  { key: 'weekly', label: '周报', icon: '📊' },
  { key: 'monthly', label: '月报', icon: '📈' },
  { key: 'custom', label: '自定义', icon: '📅' },
]

// ============================================================
// 工具函数
// ============================================================
function getBriefDateRange(type: string, customStart?: string, customEnd?: string) {
  const now = new Date()
  const today = now.toISOString().slice(0, 10)

  if (type === 'custom' && customStart && customEnd) {
    return { start: customStart, end: customEnd }
  }
  if (type === 'daily') {
    return { start: today, end: today }
  }
  if (type === 'weekly') {
    const d = new Date(now)
    const dayOfWeek = d.getDay()
    const monday = new Date(d)
    monday.setDate(d.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))
    const sunday = new Date(monday)
    sunday.setDate(monday.getDate() + 6)
    return { start: monday.toISOString().slice(0, 10), end: sunday.toISOString().slice(0, 10) }
  }
  if (type === 'monthly') {
    const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    return { start, end: end.toISOString().slice(0, 10) }
  }
  return { start: today, end: today }
}

function getBriefTitle(type: string, start: string, end: string): string {
  const weekNum = Math.ceil((new Date(start).getDate()) / 7)
  const startD = new Date(start)
  const months = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
  const year = startD.getFullYear()
  const month = months[startD.getMonth()]

  if (type === 'daily') return `${year}年${month}${startD.getDate()}日`
  if (type === 'weekly') return `${year}年${month}第${weekNum}周`
  if (type === 'monthly') return `${year}年${month}`
  return `${start} ~ ${end}`
}

/** 按项目分组 */
function groupByProject(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>()
  for (const t of tasks) {
    const key = t.project || '未分类'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(t)
  }
  return map
}

// ============================================================
// 主页面
// ============================================================
export default function BriefingPage() {
  const { tasks } = useTaskStore()

  // 状态
  const [briefType, setBriefType] = useState('weekly')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [filterProject, setFilterProject] = useState('')
  const [filterAssignee, setFilterAssignee] = useState('')
  const [copied, setCopied] = useState(false)

  const range = useMemo(
    () => getBriefDateRange(briefType, customStart, customEnd),
    [briefType, customStart, customEnd],
  )

  // 筛选任务
  const filteredTasks = useMemo(() => {
    let result = [...tasks]
    // 按日期范围筛选（截止日期在此区间内，或创建/更新在此区间）
    result = result.filter((t) => {
      const due = t.dueDate
      const created = t.createdAt.slice(0, 10)
      const updated = t.updatedAt.slice(0, 10)
      return (
        (due && due !== '待确认' && due >= range.start && due <= range.end) ||
        created >= range.start && created <= range.end ||
        updated >= range.start && updated <= range.end
      )
    })
    if (filterProject) result = result.filter((t) => t.project === filterProject)
    if (filterAssignee) result = result.filter((t) => t.assignee === filterAssignee)
    return result
  }, [tasks, range, filterProject, filterAssignee])

  // 按状态分组
  const grouped = useMemo(() => {
    const done = filteredTasks.filter((t) => t.status === 'done')
    const inProgress = filteredTasks.filter((t) => t.status === 'in_progress')
    const todo = filteredTasks.filter((t) => t.status === 'todo')
    const todayStr = new Date().toISOString().slice(0, 10)
    const overdue = filteredTasks.filter(
      (t) => t.status !== 'done' && t.dueDate && t.dueDate !== '待确认' && t.dueDate < todayStr,
    )
    return {
      done: groupByProject(done),
      inProgress: groupByProject(inProgress),
      todo: groupByProject(todo),
      overdue,
    }
  }, [filteredTasks])

  // 选项列表
  const allProjects = useMemo(() => [...new Set(tasks.map((t) => t.project).filter(Boolean))].sort(), [tasks])
  const allAssignees = useMemo(() => [...new Set(tasks.map((t) => t.assignee).filter(Boolean))].sort(), [tasks])

  // 生成简报文本
  const generateBriefingText = useCallback(() => {
    const title = getBriefTitle(briefType, range.start, range.end)
    const lines: string[] = []

    lines.push(`【工作进度简报 - ${title}】`)
    lines.push('')

    // 本周完成
    const doneList = [...grouped.done.entries()]
    lines.push(`■ 本周完成事项（共 ${filteredTasks.filter((t) => t.status === 'done').length} 项）`)
    if (doneList.length === 0) {
      lines.push('  （无）')
    } else {
      for (const [project, items] of doneList) {
        lines.push(`  [${project}]`)
        for (const t of items.sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))) {
          const dateStr = t.completedAt ? `完成于 ${t.completedAt.slice(5, 10).replace('-', '月')}日` : ''
          lines.push(`  ✓ ${t.title}（${dateStr}）`)
        }
      }
    }
    lines.push('')

    // 进行中
    const inProgressList = [...grouped.inProgress.entries()]
    lines.push(`■ 进行中事项（共 ${filteredTasks.filter((t) => t.status === 'in_progress').length} 项）`)
    if (inProgressList.length === 0) {
      lines.push('  （无）')
    } else {
      for (const [project, items] of inProgressList) {
        lines.push(`  [${project}]`)
        for (const t of items) {
          const dueStr = t.dueDate && t.dueDate !== '待确认' ? `，截止 ${t.dueDate.slice(5)}` : ''
          lines.push(`  → ${t.title}（负责人：${t.assignee}${dueStr}）`)
        }
      }
    }
    lines.push('')

    // 待启动
    const todoList = [...grouped.todo.entries()]
    lines.push(`■ 待启动事项（共 ${filteredTasks.filter((t) => t.status === 'todo').length} 项）`)
    if (todoList.length === 0) {
      lines.push('  （无）')
    } else {
      for (const [project, items] of todoList) {
        lines.push(`  [${project}]`)
        for (const t of items) {
          const dueStr = t.dueDate && t.dueDate !== '待确认' ? `，截止 ${t.dueDate.slice(5)}` : ''
          lines.push(`  ○ ${t.title}（负责人：${t.assignee}${dueStr}）`)
        }
      }
    }
    lines.push('')

    // 逾期
    lines.push(`■ 逾期未完成（共 ${grouped.overdue.length} 项）`)
    if (grouped.overdue.length === 0) {
      lines.push('  （无）')
    } else {
      for (const t of grouped.overdue.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))) {
        const dueStr = t.dueDate !== '待确认' ? `原截止 ${t.dueDate.slice(5)}` : '截止待确认'
        lines.push(`  ⚠ ${t.title}（${dueStr}，负责人：${t.assignee}）`)
      }
    }
    lines.push('')
    lines.push(`── 生成时间：${new Date().toLocaleString('zh-CN')} ──`)

    return lines.join('\n')
  }, [briefType, range, filteredTasks, grouped])

  // 复制到剪贴板
  const handleCopy = async () => {
    const text = generateBriefingText()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // 回退方案
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // 导出为文件
  const handleExport = () => {
    const text = generateBriefingText()
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `工作进度简报_${range.start}_${range.end}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const briefText = useMemo(generateBriefingText, [generateBriefingText])

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      {/* ===== 顶部控制栏 ===== */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* 简报类型 */}
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4 text-muted-foreground mr-1" />
              {BRIEF_TYPES.map((bt) => (
                <Button
                  key={bt.key}
                  size="sm"
                  variant={briefType === bt.key ? 'default' : 'outline'}
                  onClick={() => setBriefType(bt.key)}
                  className="text-xs"
                >
                  {bt.icon} {bt.label}
                </Button>
              ))}
            </div>

            {/* 自定义日期 */}
            {briefType === 'custom' && (
              <div className="flex items-center gap-2">
                <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)}
                  className="h-8 w-36 text-xs" />
                <span className="text-xs text-muted-foreground">至</span>
                <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 w-36 text-xs" />
              </div>
            )}

            {/* 筛选 */}
            <select value={filterProject} onChange={(e) => setFilterProject(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs">
              <option value="">所有项目</option>
              {allProjects.map((p) => (<option key={p} value={p}>{p}</option>))}
            </select>
            <select value={filterAssignee} onChange={(e) => setFilterAssignee(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs">
              <option value="">所有负责人</option>
              {allAssignees.map((a) => (<option key={a} value={a}>{a}</option>))}
            </select>

            {/* 操作按钮 */}
            <div className="flex items-center gap-2 ml-auto">
              <Button size="sm" variant="outline" onClick={handleCopy}>
                {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
                {copied ? '已复制' : '复制全文'}
              </Button>
              <Button size="sm" variant="outline" onClick={handleExport}>
                <Download className="h-4 w-4 mr-1" />
                导出 TXT
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== 简报预览 ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* 简报文本 */}
        <div className="lg:col-span-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4" />
                简报预览 — {getBriefTitle(briefType, range.start, range.end)}
              </CardTitle>
              <Badge variant="secondary">{filteredTasks.length} 条任务</Badge>
            </CardHeader>
            <CardContent>
              <pre className="text-sm whitespace-pre-wrap font-sans leading-relaxed bg-muted/30 rounded-lg p-4 max-h-[600px] overflow-y-auto">
                {briefText}
              </pre>
            </CardContent>
          </Card>
        </div>

        {/* 右侧统计 */}
        <div className="lg:col-span-2 space-y-3">
          <StatCard
            icon="✓"
            label="已完成"
            count={filteredTasks.filter((t) => t.status === 'done').length}
            color="text-green-600 bg-green-50 border-green-200"
          />
          <StatCard
            icon="→"
            label="进行中"
            count={filteredTasks.filter((t) => t.status === 'in_progress').length}
            color="text-blue-600 bg-blue-50 border-blue-200"
          />
          <StatCard
            icon="○"
            label="待启动"
            count={filteredTasks.filter((t) => t.status === 'todo').length}
            color="text-yellow-600 bg-yellow-50 border-yellow-200"
          />
          <StatCard
            icon="⚠"
            label="逾期"
            count={grouped.overdue.length}
            color="text-red-600 bg-red-50 border-red-200"
          />

          {/* 按项目分布 */}
          {[...groupByProject(filteredTasks).entries()].length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">按项目分布</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5">
                  {[...groupByProject(filteredTasks).entries()]
                    .sort((a, b) => b[1].length - a[1].length)
                    .map(([project, items]) => (
                      <div key={project} className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{project}</span>
                        <Badge variant="secondary">{items.length}</Badge>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================
// 统计卡片
// ============================================================
function StatCard({ icon, label, count, color }: {
  icon: string; label: string; count: number; color: string
}) {
  return (
    <div className={cn('rounded-lg border p-3 flex items-center gap-3', color)}>
      <span className="text-xl">{icon}</span>
      <div>
        <p className="text-xs opacity-70">{label}</p>
        <p className="text-xl font-bold">{count}</p>
      </div>
    </div>
  )
}
