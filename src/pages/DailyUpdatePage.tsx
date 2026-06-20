import { useState, useMemo, useCallback } from 'react'
import {
  Calendar, RotateCcw, Send, Camera, CheckCircle2,
  FileText, Plus, Clock, ScrollText, History, Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { cn } from '@/utils/cn'
import { useTaskStore } from '@/store/taskStore'
import { parseQQHistory, extractTasksFromMessages } from '@/utils/qqParser'
import type { Task, Priority } from '@/types'

// ============================================================
// 常量
// ============================================================
const PRIORITY_BADGE: Record<Priority, string> = {
  high: 'bg-red-100 text-red-700 border-red-200',
  medium: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  low: 'bg-green-100 text-green-700 border-green-200',
}

const STATUS_LABEL: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
}

// ============================================================
// 主页面
// ============================================================
export default function DailyUpdatePage() {
  const today = new Date().toISOString().slice(0, 10)
  const [selectedDate, setSelectedDate] = useState(today)

  const {
    tasks, addTask, updateTask, deleteTask,
    getTasksByDate, dailyLogs, setDailyLog, getDailyLog,
    snapshots, saveSnapshot, getSnapshot,
  } = useTaskStore()

  // ---- 今日任务 ----
  const todayTasks = useMemo(() => getTasksByDate(selectedDate), [getTasksByDate, selectedDate, tasks])
  const newTasks = useMemo(() => todayTasks.filter((t) => t.createdAt.slice(0, 10) === selectedDate), [todayTasks, selectedDate])
  const updatedTasks = useMemo(() => todayTasks.filter((t) => t.createdAt.slice(0, 10) !== selectedDate), [todayTasks, selectedDate])

  // ---- 工作日志 ----
  const [logContent, setLogContent] = useState(getDailyLog(selectedDate))
  const [logSaved, setLogSaved] = useState(false)

  // ---- 快照状态 ----
  const snapshot = useMemo(() => getSnapshot(selectedDate), [getSnapshot, selectedDate, snapshots])

  // ---- 快捷导入 ----
  const [pasteText, setPasteText] = useState('')
  const [importTarget, setImportTarget] = useState('')
  const [importStatus, setImportStatus] = useState<'idle' | 'parsing' | 'done'>('idle')

  // ---- 快捷添加 ----
  const [quickTitle, setQuickTitle] = useState('')
  const [quickAssignee, setQuickAssignee] = useState('')
  const [quickPriority, setQuickPriority] = useState<Priority>('medium')
  const [quickDueDate, setQuickDueDate] = useState('')
  const [quickAdded, setQuickAdded] = useState(false)

  // ---- 今日统计 ----
  const todayStats = useMemo(() => {
    const done = todayTasks.filter((t) => t.status === 'done').length
    const overdue = todayTasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate !== '待确认' && t.dueDate < selectedDate).length
    return { total: todayTasks.length, done, overdue, newCount: newTasks.length }
  }, [todayTasks, newTasks, selectedDate])

  // ---- 事件 ----
  const handleSaveLog = () => {
    setDailyLog(selectedDate, logContent)
    setLogSaved(true)
    setTimeout(() => setLogSaved(false), 2000)
  }

  const handleDateChange = (date: string) => {
    setSelectedDate(date)
    setLogContent(getDailyLog(date))
    setPasteText('')
    setImportStatus('idle')
    setQuickAdded(false)
  }

  const handleQuickImport = useCallback(() => {
    if (!pasteText.trim() || !importTarget.trim()) return
    setImportStatus('parsing')
    setTimeout(() => {
      try {
        const { messages } = parseQQHistory(pasteText, importTarget)
        const extracted = extractTasksFromMessages(messages, importTarget)
        for (const task of extracted) {
          // 确保创建时间落在选定的日期
          addTask({ ...task, createdAt: new Date(`${selectedDate}T12:00:00`).toISOString() })
        }
        setImportStatus('done')
        setPasteText('')
        setImportTarget('')
      } catch {
        setImportStatus('idle')
      }
    }, 100)
  }, [pasteText, importTarget, selectedDate, addTask])

  const handleQuickAdd = () => {
    if (!quickTitle.trim() || !quickAssignee.trim()) return
    addTask({
      title: quickTitle,
      description: '',
      source: 'manual',
      assignee: quickAssignee,
      assigner: '手动添加',
      project: '',
      priority: quickPriority,
      status: 'todo',
      dueDate: quickDueDate || '待确认',
      completedAt: null,
      completionNote: '',
      tags: [],
      sourceMessage: '',
      createdAt: new Date(`${selectedDate}T12:00:00`).toISOString(),
    })
    setQuickTitle('')
    setQuickAssignee('')
    setQuickDueDate('')
    setQuickPriority('medium')
    setQuickAdded(true)
    setTimeout(() => setQuickAdded(false), 2000)
  }

  const handleSnapshot = () => {
    saveSnapshot(selectedDate)
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      {/* ===== 顶部日期栏 ===== */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="h-7 w-36 text-sm border-0 bg-transparent p-0 focus-visible:ring-0"
          />
          {selectedDate !== today && (
            <Button size="sm" variant="ghost" onClick={() => handleDateChange(today)}>
              <RotateCcw className="h-3.5 w-3.5 mr-1" />
              回到今天
            </Button>
          )}
        </div>

        {/* 今日统计 */}
        <Badge variant="secondary" className="text-sm px-3 py-1">
          <Clock className="h-3.5 w-3.5 mr-1" />
          今日 {todayStats.total} 条
        </Badge>
        <Badge variant="secondary" className="text-sm px-3 py-1">
          <Plus className="h-3.5 w-3.5 mr-1" />
          新增 {todayStats.newCount}
        </Badge>
        {todayStats.done > 0 && (
          <Badge className="text-sm px-3 py-1 bg-green-100 text-green-700 border-green-200">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
            完成 {todayStats.done}
          </Badge>
        )}
        {todayStats.overdue > 0 && (
          <Badge className="text-sm px-3 py-1 bg-red-100 text-red-700 border-red-200">
            超期 {todayStats.overdue}
          </Badge>
        )}

        {/* 快照指示 */}
        {snapshot && (
          <Badge variant="outline" className="text-xs ml-auto">
            <Camera className="h-3 w-3 mr-1" />
            已有快照 ({new Date(snapshot.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })})
          </Badge>
        )}
      </div>

      {/* ===== 内容区 ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* ---- 左：今日任务列表 (占 2/3) ---- */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ScrollText className="h-4 w-4" />
                {selectedDate === today ? '今日任务动态' : `${selectedDate} 任务动态`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {todayTasks.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <FileText className="h-10 w-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">当天无任务动态</p>
                  <p className="text-xs mt-1">导入聊天记录或手动添加任务后将显示在此处</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {/* 新增任务 */}
                  {newTasks.length > 0 && (
                    <div className="mb-3">
                      <Badge variant="secondary" className="mb-2">新增 {newTasks.length} 条</Badge>
                      {newTasks.map((task) => (
                        <TaskRow key={task.id} task={task} isNew updateTask={updateTask} deleteTask={deleteTask} />
                      ))}
                    </div>
                  )}
                  {/* 更新任务 */}
                  {updatedTasks.length > 0 && (
                    <div>
                      <Badge variant="outline" className="mb-2">更新 {updatedTasks.length} 条</Badge>
                      {updatedTasks.map((task) => (
                        <TaskRow key={task.id} task={task} updateTask={updateTask} deleteTask={deleteTask} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ---- 右：快速操作区 (占 1/3) ---- */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Send className="h-4 w-4" />
                快速操作
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="import">
                <TabsList className="w-full">
                  <TabsTrigger value="import" className="flex-1 text-xs">导入消息</TabsTrigger>
                  <TabsTrigger value="quick" className="flex-1 text-xs">快捷添加</TabsTrigger>
                </TabsList>

                {/* 快捷导入 */}
                <TabsContent value="import" className="space-y-2">
                  <Input
                    placeholder="负责人姓名"
                    className="h-8 text-sm"
                    value={importTarget}
                    onChange={(e) => setImportTarget(e.target.value)}
                  />
                  <Textarea
                    placeholder="粘贴今日新增的聊天记录…"
                    className="h-32 text-xs font-mono resize-y"
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                  />
                  <Button
                    size="sm"
                    className="w-full"
                    disabled={!pasteText.trim() || !importTarget.trim() || importStatus === 'parsing'}
                    onClick={handleQuickImport}
                  >
                    {importStatus === 'parsing' ? (
                      <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> 解析中…</>
                    ) : importStatus === 'done' ? (
                      <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> 已导入</>
                    ) : (
                      '导入并提取任务'
                    )}
                  </Button>
                </TabsContent>

                {/* 快捷添加任务 */}
                <TabsContent value="quick" className="space-y-2">
                  <Input
                    placeholder="任务标题 *"
                    className="h-8 text-sm"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Input
                      placeholder="负责人 *"
                      className="h-8 text-sm flex-1"
                      value={quickAssignee}
                      onChange={(e) => setQuickAssignee(e.target.value)}
                    />
                    <select
                      value={quickPriority}
                      onChange={(e) => setQuickPriority(e.target.value as Priority)}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs w-20"
                    >
                      <option value="high">🔴 高</option>
                      <option value="medium">🟡 中</option>
                      <option value="low">🟢 低</option>
                    </select>
                  </div>
                  <Input
                    type="date"
                    className="h-8 text-sm"
                    value={quickDueDate}
                    onChange={(e) => setQuickDueDate(e.target.value)}
                  />
                  <Button
                    size="sm"
                    className="w-full"
                    disabled={!quickTitle.trim() || !quickAssignee.trim()}
                    onClick={handleQuickAdd}
                  >
                    {quickAdded ? (
                      <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> 已添加</>
                    ) : (
                      <><Plus className="h-3.5 w-3.5 mr-1" /> 快速添加任务</>
                    )}
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* 工作日志 */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4" />
                今日工作日志
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Textarea
                placeholder="记录今天的工作进展、遇到的问题、明天的计划…"
                className="h-32 text-sm resize-y"
                value={logContent}
                onChange={(e) => setLogContent(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                className="w-full"
                onClick={handleSaveLog}
              >
                {logSaved ? (
                  <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> 已保存</>
                ) : (
                  '保存日志'
                )}
              </Button>
            </CardContent>
          </Card>

          {/* 快照按钮 */}
          <Button
            className="w-full"
            size="lg"
            onClick={handleSnapshot}
          >
            <Camera className="h-4 w-4 mr-2" />
            生成今日进度快照
          </Button>
          <p className="text-xs text-muted-foreground text-center">
            快照将保存当前所有任务状态和日志，供日后对比查看
          </p>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// 任务行子组件
// ============================================================
function TaskRow({
  task,
  isNew,
  updateTask,
  deleteTask,
}: {
  task: Task
  isNew?: boolean
  updateTask: (id: string, patch: Partial<Task>) => void
  deleteTask: (id: string) => void
}) {
  return (
    <div className={cn(
      'flex items-center gap-2 py-2 px-3 rounded-md hover:bg-muted/50 transition-colors text-sm',
      isNew && 'border-l-2 border-l-primary',
    )}>
      {/* 状态切换 */}
      <button
        onClick={() => updateTask(task.id, {
          status: task.status === 'todo' ? 'in_progress'
            : task.status === 'in_progress' ? 'done'
            : 'todo',
        })}
        className="shrink-0"
        title="点击切换状态"
      >
        <CheckCircle2 className={cn(
          'h-4 w-4',
          task.status === 'done' ? 'text-green-500' : task.status === 'in_progress' ? 'text-blue-400' : 'text-muted-foreground/30',
        )} />
      </button>

      {/* 标题 */}
      <span className={cn('flex-1 truncate', task.status === 'done' && 'line-through text-muted-foreground')}>
        {task.title}
      </span>

      {/* 元信息 */}
      <span className={cn('text-xs px-1.5 py-0.5 rounded border', PRIORITY_BADGE[task.priority])}>
        {task.priority === 'high' ? '高' : task.priority === 'medium' ? '中' : '低'}
      </span>
      <span className="text-xs text-muted-foreground w-12 text-right">{STATUS_LABEL[task.status]}</span>
      <span className="text-xs text-muted-foreground w-16 text-right">{task.assignee}</span>

      {/* 删除 */}
      <button
        onClick={() => { if (confirm('删除此任务？')) deleteTask(task.id) }}
        className="text-xs text-muted-foreground hover:text-destructive opacity-0 hover:opacity-100 transition-opacity"
      >
        ×
      </button>
    </div>
  )
}
