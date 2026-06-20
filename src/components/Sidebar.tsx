import { useState, useRef } from 'react'
import {
  FileText, Columns3, CalendarDays, BarChart3, ClipboardList,
  Download, Upload, Settings, AlertCircle, FolderOpen,
} from 'lucide-react'
import { cn } from '@/utils/cn'
import { useTaskStore } from '@/store/taskStore'
import { exportData, downloadJSON, importData } from '@/utils/storage'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import type { Project } from '@/types'

// 导航项配置
const NAV_ITEMS = [
  { key: 'import', label: '消息导入', icon: FileText },
  { key: 'kanban', label: '任务看板', icon: Columns3 },
  { key: 'daily', label: '每日更新', icon: CalendarDays },
  { key: 'report', label: '汇总报表', icon: BarChart3 },
  { key: 'briefing', label: '进度简报', icon: ClipboardList },
]

// 预设项目颜色
const PROJECT_COLORS = [
  '#3b82f6', '#22c55e', '#f59e0b', '#ef4444',
  '#8b5cf6', '#06b6d4', '#ec4899', '#64748b',
]

interface SidebarProps {
  currentPage: string
  onNavigate: (page: string) => void
}

export default function Sidebar({ currentPage, onNavigate }: SidebarProps) {
  const {
    tasks, projects, addProject, updateProject, archiveProject,
    dailyLogs, snapshots, importFromJSON,
  } = useTaskStore()

  const [projectOpen, setProjectOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [importJson, setImportJson] = useState('')
  const [importMsg, setImportMsg] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  // 统计
  const today = new Date().toISOString().slice(0, 10)
  const todoCount = tasks.filter((t) => t.status === 'todo').length
  const overdueCount = tasks.filter(
    (t) => t.status !== 'done' && t.dueDate && t.dueDate !== '待确认' && t.dueDate < today,
  ).length
  const activeProjects = projects.filter((p) => !p.archived)

  // 导出
  const handleExport = () => {
    const payload = {
      version: 2 as const,
      exportedAt: new Date().toISOString(),
      tasks,
      projects,
      dailyLogs,
      snapshots,
    }
    const json = exportData(payload)
    downloadJSON(`task-planner-backup-${today}.json`, json)
  }

  // 导入（文件）
  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const text = ev.target?.result as string
      const result = importData(text)
      if (result.success && result.data) {
        importFromJSON(JSON.stringify({ version: result.data.version, exportedAt: result.data.exportedAt, tasks: result.data.tasks }))
        setImportMsg(`成功导入 ${result.data.tasks.length} 条任务`)
      } else {
        setImportMsg(result.error || '导入失败')
      }
    }
    reader.readAsText(file)
  }

  // 导入（粘贴）
  const handleImportText = () => {
    if (!importJson.trim()) return
    const result = importData(importJson)
    if (result.success && result.data) {
      importFromJSON(JSON.stringify({ version: result.data.version, exportedAt: result.data.exportedAt, tasks: result.data.tasks }))
      setImportMsg(`成功导入 ${result.data.tasks.length} 条任务`)
      setImportJson('')
    } else {
      setImportMsg(result.error || '导入失败')
    }
  }

  // 项目操作
  const handleAddProject = () => {
    if (!newProjectName.trim()) return
    addProject({ name: newProjectName.trim(), color: PROJECT_COLORS[activeProjects.length % PROJECT_COLORS.length] })
    setNewProjectName('')
  }

  return (
    <aside className="w-56 border-r bg-card flex flex-col h-screen shrink-0">
      {/* Logo */}
      <div className="px-4 py-3 border-b">
        <h1 className="text-base font-bold">Task Planner</h1>
      </div>

      {/* 导航 */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active = currentPage === item.key
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={cn(
                'w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors text-left',
                active
                  ? 'bg-primary text-primary-foreground font-medium'
                  : 'hover:bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">{item.label}</span>
              {/* 看板页显示徽标 */}
              {item.key === 'kanban' && (
                <div className="flex items-center gap-1">
                  {todoCount > 0 && (
                    <Badge variant={active ? 'secondary' : 'outline'} className="text-xs px-1.5 h-4 min-w-4 justify-center">
                      {todoCount}
                    </Badge>
                  )}
                  {overdueCount > 0 && (
                    <Badge className="text-xs px-1.5 h-4 min-w-4 justify-center bg-red-500 text-white border-0">
                      {overdueCount}
                    </Badge>
                  )}
                </div>
              )}
            </button>
          )
        })}
      </nav>

      {/* 项目管理入口 */}
      <div className="px-3 py-2 border-t">
        <button
          onClick={() => setProjectOpen(true)}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <FolderOpen className="h-4 w-4" />
          项目管理
          <Badge variant="secondary" className="ml-auto text-xs">{activeProjects.length}</Badge>
        </button>
      </div>

      {/* 导入导出 */}
      <div className="px-3 py-2 border-t space-y-1">
        <Button variant="ghost" size="sm" className="w-full justify-start text-xs" onClick={handleExport}>
          <Download className="h-3.5 w-3.5 mr-1.5" />
          导出数据 (JSON)
        </Button>
        <Button variant="ghost" size="sm" className="w-full justify-start text-xs" onClick={() => setImportOpen(true)}>
          <Upload className="h-3.5 w-3.5 mr-1.5" />
          导入备份
        </Button>
      </div>

      {/* 项目管理对话框 */}
      <Dialog open={projectOpen} onOpenChange={setProjectOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              项目管理
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {/* 添加新项目 */}
            <div className="flex gap-2">
              <Input
                placeholder="项目名称"
                className="h-8 text-sm"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddProject()}
              />
              <Button size="sm" onClick={handleAddProject} disabled={!newProjectName.trim()}>添加</Button>
            </div>
            {/* 项目列表 */}
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {activeProjects.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">暂无项目，可新建项目为任务归类</p>
              ) : (
                activeProjects.map((p) => (
                  <div key={p.id} className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-muted/50 text-sm">
                    {/* 颜色标签 */}
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    {/* 名称（支持双击编辑） */}
                    {editingProject?.id === p.id ? (
                      <Input
                        className="h-7 text-sm flex-1"
                        value={editingProject.name}
                        onChange={(e) => setEditingProject({ ...editingProject, name: e.target.value })}
                        onBlur={() => {
                          if (editingProject.name.trim()) {
                            updateProject(p.id, { name: editingProject.name.trim() })
                          }
                          setEditingProject(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (editingProject.name.trim()) updateProject(p.id, { name: editingProject.name.trim() })
                            setEditingProject(null)
                          }
                        }}
                        autoFocus
                      />
                    ) : (
                      <span
                        className="flex-1 truncate cursor-pointer"
                        onDoubleClick={() => setEditingProject(p)}
                      >
                        {p.name}
                      </span>
                    )}
                    {/* 颜色选择 */}
                    <div className="flex items-center gap-0.5">
                      {PROJECT_COLORS.slice(0, 4).map((c) => (
                        <button
                          key={c}
                          className="w-4 h-4 rounded-full border hover:scale-110 transition-transform"
                          style={{ backgroundColor: c }}
                          onClick={() => updateProject(p.id, { color: c })}
                        />
                      ))}
                    </div>
                    {/* 归档按钮 */}
                    <button
                      className="text-xs text-muted-foreground hover:text-destructive shrink-0"
                      onClick={() => { if (confirm(`归档项目「${p.name}」？归档后可在过滤器中查看。`)) archiveProject(p.id) }}
                    >
                      归档
                    </button>
                  </div>
                ))
              )}
            </div>
            {/* 已归档 */}
            {projects.filter((p) => p.archived).length > 0 && (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">已归档 ({projects.filter((p) => p.archived).length})</summary>
                <div className="mt-1 space-y-1">
                  {projects.filter((p) => p.archived).map((p) => (
                    <div key={p.id} className="flex items-center gap-2 py-1 px-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                      <span className="flex-1 truncate line-through">{p.name}</span>
                      <button className="text-xs hover:text-foreground"
                        onClick={() => archiveProject(p.id)}>恢复</button>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 导入备份对话框 */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-4 w-4" />
              导入备份
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Button variant="outline" size="sm" className="w-full" onClick={() => fileInputRef.current?.click()}>
              选择备份文件
            </Button>
            <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleFileImport} />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              或粘贴 JSON
              <span className="h-px flex-1 bg-border" />
            </div>
            <textarea
              className="w-full h-32 rounded-md border border-input bg-background px-3 py-2 text-xs font-mono resize-y"
              placeholder="粘贴 JSON 备份内容…"
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
            />
            <Button size="sm" className="w-full" onClick={handleImportText} disabled={!importJson.trim()}>
              合并导入
            </Button>
            {importMsg && (
              <p className={cn('text-xs', importMsg.includes('失败') ? 'text-red-500' : 'text-green-600')}>
                {importMsg}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </aside>
  )
}
