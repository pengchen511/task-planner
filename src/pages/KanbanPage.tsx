import { useState, useMemo } from 'react'
import {
  Plus, Edit3, CheckCircle2, Circle, Clock, PlayCircle,
  AlertCircle, User, FolderKanban, Calendar, SearchX, Filter,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/utils/cn'
import { useTaskStore } from '@/store/taskStore'
import type { Task, TaskStatus, Priority } from '@/types'

// ============================================================
// 常量配置
// ============================================================
const COLUMNS: { status: TaskStatus; label: string; icon: React.ReactNode }[] = [
  { status: 'todo', label: '待办', icon: <Circle className="h-4 w-4" /> },
  { status: 'in_progress', label: '进行中', icon: <PlayCircle className="h-4 w-4" /> },
  { status: 'done', label: '已完成', icon: <CheckCircle2 className="h-4 w-4" /> },
]

const PRIORITY_CONFIG: Record<Priority, { label: string; bg: string; bar: string }> = {
  high: { label: '高', bg: 'bg-red-50 border-red-200', bar: 'bg-red-500' },
  medium: { label: '中', bg: 'bg-yellow-50 border-yellow-200', bar: 'bg-yellow-500' },
  low: { label: '低', bg: 'bg-green-50 border-green-200', bar: 'bg-green-500' },
}

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'high', label: '🔴 高' },
  { value: 'medium', label: '🟡 中' },
  { value: 'low', label: '🟢 低' },
]

// ============================================================
// 工具函数
// ============================================================
function isOverdue(dueDate: string): boolean {
  if (!dueDate || dueDate === '待确认') return false
  const today = new Date().toISOString().slice(0, 10)
  return dueDate < today
}

function fmtDate(d: string): string {
  if (!d || d === '待确认') return '待确认'
  // 只显示 MM-DD
  const parts = d.split('-')
  return parts.length === 3 ? `${parseInt(parts[1])}/${parseInt(parts[2])}` : d
}

// ============================================================
// 主页面
// ============================================================
export default function KanbanPage() {
  const { tasks, updateTask, deleteTask, addTask } = useTaskStore()

  // 筛选状态
  const [filterProject, setFilterProject] = useState('')
  const [filterAssignee, setFilterAssignee] = useState('')
  const [filterPriority, setFilterPriority] = useState<Priority | ''>('')

  // 侧滑编辑面板
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  // 完成对话框
  const [completeTask, setCompleteTask] = useState<Task | null>(null)
  const [completeTime, setCompleteTime] = useState('')
  const [completeNote, setCompleteNote] = useState('')

  // 手动添加对话框
  const [addOpen, setAddOpen] = useState(false)
  const [newTaskForm, setNewTaskForm] = useState({
    title: '', description: '', assignee: '', assigner: '', project: '',
    priority: 'medium' as Priority, dueDate: '', tags: '',
  })

  // ---- 筛选后的任务 ----
  const filtered = useMemo(() => {
    let result = [...tasks]
    if (filterProject) result = result.filter((t) => t.project === filterProject)
    if (filterAssignee) result = result.filter((t) => t.assignee === filterAssignee)
    if (filterPriority) result = result.filter((t) => t.priority === filterPriority)
    return result
  }, [tasks, filterProject, filterAssignee, filterPriority])

  // 按看板列分组
  const columns = useMemo(() => {
    return COLUMNS.map((col) => ({
      ...col,
      tasks: filtered
        .filter((t) => t.status === col.status)
        .sort((a, b) => {
          // 超期优先 → 优先级高优先 → 截止日期近优先
          const aOver = isOverdue(a.dueDate) ? 0 : 1
          const bOver = isOverdue(b.dueDate) ? 0 : 1
          if (aOver !== bOver) return aOver - bOver
          const pOrder = { high: 0, medium: 1, low: 2 }
          if (pOrder[a.priority] !== pOrder[b.priority]) return pOrder[a.priority] - pOrder[b.priority]
          return (a.dueDate || '').localeCompare(b.dueDate || '')
        }),
    }))
  }, [filtered])

  // 筛选器选项（动态提取）
  const allProjects = useMemo(() => [...new Set(tasks.map((t) => t.project).filter(Boolean))].sort(), [tasks])
  const allAssignees = useMemo(() => [...new Set(tasks.map((t) => t.assignee).filter(Boolean))].sort(), [tasks])

  // ---- 事件 ----
  const openEdit = (task: Task) => { setEditingTask({ ...task }); setSheetOpen(true) }

  const saveEdit = () => {
    if (editingTask) {
      updateTask(editingTask.id, editingTask)
      setSheetOpen(false)
    }
  }

  const openComplete = (task: Task) => {
    setCompleteTask(task)
    setCompleteTime(new Date().toISOString().slice(0, 16))
    setCompleteNote('')
  }

  const confirmComplete = () => {
    if (completeTask) {
      updateTask(completeTask.id, {
        status: 'done',
        completedAt: new Date(completeTime).toISOString(),
        completionNote: completeNote,
      })
      setCompleteTask(null)
    }
  }

  const handleAddManual = () => {
    const now = new Date().toISOString()
    addTask({
      title: newTaskForm.title,
      description: newTaskForm.description,
      source: 'manual',
      assignee: newTaskForm.assignee,
      assigner: newTaskForm.assigner,
      project: newTaskForm.project,
      priority: newTaskForm.priority,
      status: 'todo',
      dueDate: newTaskForm.dueDate || '待确认',
      completedAt: null,
      completionNote: '',
      tags: newTaskForm.tags ? newTaskForm.tags.split(/[,，]/).map((s) => s.trim()) : [],
      sourceMessage: '',
    })
    setAddOpen(false)
    setNewTaskForm({ title: '', description: '', assignee: '', assigner: '', project: '', priority: 'medium', dueDate: '', tags: '' })
  }

  // ---- 统计 ----
  const stats = useMemo(() => {
    const total = tasks.length
    const done = tasks.filter((t) => t.status === 'done').length
    const overdue = tasks.filter((t) => t.status !== 'done' && isOverdue(t.dueDate)).length
    return { total, done, overdue }
  }, [tasks])

  // ============================================================
  // 渲染
  // ============================================================
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      {/* ===== 顶部操作栏 ===== */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* 统计卡片 */}
        <div className="flex items-center gap-3 mr-auto">
          <Badge variant="secondary" className="text-sm px-3 py-1">
            <FolderKanban className="h-3.5 w-3.5 mr-1" />
            {stats.total} 条任务
          </Badge>
          <Badge variant="secondary" className="text-sm px-3 py-1">
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
            {stats.done} 已完成
          </Badge>
          {stats.overdue > 0 && (
            <Badge className="text-sm px-3 py-1 bg-red-100 text-red-700 border-red-200">
              <AlertCircle className="h-3.5 w-3.5 mr-1" />
              {stats.overdue} 超期
            </Badge>
          )}
        </div>

        {/* 筛选器 */}
        <Filter className="h-4 w-4 text-muted-foreground" />
        <select
          value={filterProject}
          onChange={(e) => setFilterProject(e.target.value)}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          <option value="">所有项目</option>
          {allProjects.map((p) => (<option key={p} value={p}>{p}</option>))}
        </select>
        <select
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          <option value="">所有负责人</option>
          {allAssignees.map((a) => (<option key={a} value={a}>{a}</option>))}
        </select>
        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value as Priority | '')}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          <option value="">所有优先级</option>
          {PRIORITY_OPTIONS.map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
        </select>

        {/* 手动添加按钮 */}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-1" />
              手动添加任务
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>新建任务</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Input placeholder="任务标题 *" value={newTaskForm.title}
                onChange={(e) => setNewTaskForm((f) => ({ ...f, title: e.target.value }))} />
              <Textarea placeholder="任务描述" className="h-20" value={newTaskForm.description}
                onChange={(e) => setNewTaskForm((f) => ({ ...f, description: e.target.value }))} />
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="负责人 *" value={newTaskForm.assignee}
                  onChange={(e) => setNewTaskForm((f) => ({ ...f, assignee: e.target.value }))} />
                <Input placeholder="指派人" value={newTaskForm.assigner}
                  onChange={(e) => setNewTaskForm((f) => ({ ...f, assigner: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="项目" value={newTaskForm.project}
                  onChange={(e) => setNewTaskForm((f) => ({ ...f, project: e.target.value }))} />
                <select value={newTaskForm.priority}
                  onChange={(e) => setNewTaskForm((f) => ({ ...f, priority: e.target.value as Priority }))}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                  {PRIORITY_OPTIONS.map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" placeholder="截止日期" value={newTaskForm.dueDate}
                  onChange={(e) => setNewTaskForm((f) => ({ ...f, dueDate: e.target.value }))} />
                <Input placeholder="标签（逗号分隔）" value={newTaskForm.tags}
                  onChange={(e) => setNewTaskForm((f) => ({ ...f, tags: e.target.value }))} />
              </div>
              <Button className="w-full" onClick={handleAddManual} disabled={!newTaskForm.title.trim() || !newTaskForm.assignee.trim()}>
                创建任务
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* ===== 三列看板 ===== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {columns.map((col) => (
          <div key={col.status} className="flex flex-col min-h-[500px]">
            {/* 列头 */}
            <div className="flex items-center gap-2 mb-3 px-1">
              {col.icon}
              <h3 className="font-semibold text-sm">{col.label}</h3>
              <Badge variant="secondary" className="ml-auto text-xs">{col.tasks.length}</Badge>
            </div>

            {/* 任务卡片列表 */}
            <div className="flex-1 space-y-2 bg-muted/30 rounded-lg p-2">
              {col.tasks.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <SearchX className="h-8 w-8 mb-2 opacity-30" />
                  <p className="text-xs">暂无任务</p>
                </div>
              )}
              {col.tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onClick={() => openEdit(task)}
                  onMarkDone={col.status !== 'done' ? () => openComplete(task) : undefined}
                  onStatusChange={(status) => updateTask(task.id, { status })}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* ===== 侧滑编辑面板 ===== */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>编辑任务</SheetTitle>
          </SheetHeader>
          {editingTask && (
            <div className="mt-6 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">标题</label>
                <Input value={editingTask.title}
                  onChange={(e) => setEditingTask((t) => t ? { ...t, title: e.target.value } : null)} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">描述</label>
                <Textarea className="h-24" value={editingTask.description}
                  onChange={(e) => setEditingTask((t) => t ? { ...t, description: e.target.value } : null)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">负责人</label>
                  <Input value={editingTask.assignee}
                    onChange={(e) => setEditingTask((t) => t ? { ...t, assignee: e.target.value } : null)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">指派人</label>
                  <Input value={editingTask.assigner}
                    onChange={(e) => setEditingTask((t) => t ? { ...t, assigner: e.target.value } : null)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">项目</label>
                  <Input value={editingTask.project}
                    onChange={(e) => setEditingTask((t) => t ? { ...t, project: e.target.value } : null)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">优先级</label>
                  <select value={editingTask.priority}
                    onChange={(e) => setEditingTask((t) => t ? { ...t, priority: e.target.value as Priority } : null)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                    {PRIORITY_OPTIONS.map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">截止日期</label>
                  <Input type="date" value={editingTask.dueDate !== '待确认' ? editingTask.dueDate : ''}
                    onChange={(e) => setEditingTask((t) => t ? { ...t, dueDate: e.target.value } : null)} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">状态</label>
                  <select value={editingTask.status}
                    onChange={(e) => setEditingTask((t) => t ? { ...t, status: e.target.value as TaskStatus } : null)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                    <option value="todo">待办</option>
                    <option value="in_progress">进行中</option>
                    <option value="done">已完成</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">标签（逗号分隔）</label>
                <Input value={editingTask.tags.join(', ')}
                  onChange={(e) => setEditingTask((t) => t ? { ...t, tags: e.target.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean) } : null)} />
              </div>
              <div className="flex gap-2 pt-2">
                <Button className="flex-1" onClick={saveEdit}>保存修改</Button>
                <Button variant="destructive" onClick={() => {
                  if (confirm('确定删除此任务？')) {
                    deleteTask(editingTask.id)
                    setSheetOpen(false)
                  }
                }}>删除</Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* ===== 完成确认对话框 ===== */}
      <Dialog open={!!completeTask} onOpenChange={(v) => { if (!v) setCompleteTask(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>标记完成</DialogTitle>
          </DialogHeader>
          {completeTask && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{completeTask.title}</span>
              </p>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">实际完成时间</label>
                <Input type="datetime-local" value={completeTime}
                  onChange={(e) => setCompleteTime(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">完成说明（选填）</label>
                <Textarea className="h-20" placeholder="简述完成情况…" value={completeNote}
                  onChange={(e) => setCompleteNote(e.target.value)} />
              </div>
              <Button className="w-full" onClick={confirmComplete}>
                <CheckCircle2 className="h-4 w-4 mr-1" />
                确认完成
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================================
// 任务卡片子组件
// ============================================================
function TaskCard({
  task,
  onClick,
  onMarkDone,
  onStatusChange,
}: {
  task: Task
  onClick: () => void
  onMarkDone?: () => void
  onStatusChange: (status: TaskStatus) => void
}) {
  const overdue = task.status !== 'done' && isOverdue(task.dueDate)
  const pc = PRIORITY_CONFIG[task.priority]

  return (
    <div
      className={cn(
        'bg-card border rounded-lg p-3 cursor-pointer hover:shadow-md transition-shadow group relative',
        pc.bg,
        overdue && 'ring-1 ring-red-300',
      )}
      onClick={onClick}
    >
      {/* 优先级色条 */}
      <div className={cn('absolute left-0 top-0 bottom-0 w-1 rounded-l-lg', pc.bar)} />

      <div className="ml-2 space-y-1.5">
        {/* 标题 */}
        <p className="text-sm font-medium leading-snug pr-6">{task.title}</p>

        {/* 元信息 */}
        <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
          <span className="flex items-center gap-1">
            <User className="h-3 w-3" />
            {task.assignee}
          </span>
          {task.project && (
            <span className="flex items-center gap-1">
              <FolderKanban className="h-3 w-3" />
              {task.project}
            </span>
          )}
          <span className={cn('flex items-center gap-1', overdue && 'text-red-600 font-medium')}>
            <Calendar className="h-3 w-3" />
            {fmtDate(task.dueDate)}
            {overdue && ' ⚠'}
          </span>
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center gap-1 pt-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={(e) => { e.stopPropagation(); onClick() }}>
            <Edit3 className="h-3 w-3 mr-0.5" />编辑
          </Button>
          {onMarkDone && (
            <Button size="sm" variant="ghost" className="h-6 text-xs text-green-600"
              onClick={(e) => { e.stopPropagation(); onMarkDone() }}>
              <CheckCircle2 className="h-3 w-3 mr-0.5" />完成
            </Button>
          )}
          {task.status === 'todo' && (
            <Button size="sm" variant="ghost" className="h-6 text-xs"
              onClick={(e) => { e.stopPropagation(); onStatusChange('in_progress') }}>
              <PlayCircle className="h-3 w-3 mr-0.5" />开始
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
