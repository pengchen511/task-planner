import { useState, useCallback, type DragEvent } from 'react'
import { Upload, FileText, Trash2, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, UserPlus, Loader2 } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/utils/cn'
import { parseQQHistory, extractTasksFromMessages } from '@/utils/qqParser'
import { useTaskStore } from '@/store/taskStore'
import type { ParsedMessage, Task, Priority } from '@/types'

// ============================================================
// 优先级配置
// ============================================================
const PRIORITY_OPTIONS: { value: Priority; label: string; color: string }[] = [
  { value: 'high', label: '🔴 高', color: 'border-red-300 bg-red-50 text-red-700' },
  { value: 'medium', label: '🟡 中', color: 'border-yellow-300 bg-yellow-50 text-yellow-700' },
  { value: 'low', label: '🟢 低', color: 'border-green-300 bg-green-50 text-green-700' },
]

// ============================================================
// 页面组件
// ============================================================
export default function ImportPage() {
  // ---- 状态 ----
  const [activeTab, setActiveTab] = useState('upload')
  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileLineCount, setFileLineCount] = useState(0)
  const [dragOver, setDragOver] = useState(false)

  // 解析状态
  const [parseStatus, setParseStatus] = useState<'idle' | 'parsing' | 'done' | 'error'>('idle')
  const [parseError, setParseError] = useState('')
  const [parsedMessages, setParsedMessages] = useState<ParsedMessage[]>([])
  const [availableSenders, setAvailableSenders] = useState<string[]>([])

  // 负责人选择
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([])
  const [manualAssignee, setManualAssignee] = useState('')

  // 提取的任务
  const [extractedTasks, setExtractedTasks] = useState<Task[]>([])
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null)
  const [addingAll, setAddingAll] = useState(false)

  const addTask = useTaskStore((s) => s.addTask)

  // ---- 文件处理 ----
  const handleFile = useCallback((file: File) => {
    if (!file.name.endsWith('.txt')) {
      setParseStatus('error')
      setParseError('仅支持 .txt 文件')
      return
    }
    setFileName(file.name)
    setParseStatus('parsing')
    setParseError('')

    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      setRawText(text)
      setFileLineCount(text.split(/\r?\n/).length)
      // 自动解析
      const result = parseQQHistory(text, '')
      setParsedMessages(result.messages)
      setAvailableSenders(result.senders)
      setParseStatus('done')
    }
    reader.onerror = () => {
      setParseStatus('error')
      setParseError('文件读取失败，请重试')
    }
    reader.readAsText(file)
  }, [])

  // 拖拽事件
  const onDragOver = (e: DragEvent) => { e.preventDefault(); setDragOver(true) }
  const onDragLeave = () => setDragOver(false)
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }

  // ---- 粘贴解析 ----
  const handlePasteParse = useCallback(() => {
    if (!rawText.trim()) return
    setParseStatus('parsing')
    setParseError('')
    // 给浏览器一点时间渲染 loading 状态
    setTimeout(() => {
      try {
        const result = parseQQHistory(rawText, '')
        setParsedMessages(result.messages)
        setAvailableSenders(result.senders)
        setFileLineCount(rawText.split(/\r?\n/).length)
        setParseStatus('done')
      } catch (e) {
        setParseStatus('error')
        setParseError(e instanceof Error ? e.message : '解析失败')
      }
    }, 100)
  }, [rawText])

  // ---- 负责人操作 ----
  const toggleSender = (name: string) => {
    setSelectedAssignees((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    )
  }

  const addManualAssignee = () => {
    const name = manualAssignee.trim()
    if (name && !selectedAssignees.includes(name)) {
      setSelectedAssignees((prev) => [...prev, name])
    }
    setManualAssignee('')
  }

  // ---- 任务提取 ----
  const handleExtract = () => {
    if (selectedAssignees.length === 0) return

    let allTasks: Task[] = []
    for (const assignee of selectedAssignees) {
      const tasks = extractTasksFromMessages(parsedMessages, assignee)
      allTasks = allTasks.concat(tasks)
    }
    // 去重：相同来源消息 + 相同负责人 → 只保留一条
    const seen = new Set<string>()
    allTasks = allTasks.filter((t) => {
      const key = `${t.sourceMessage}|${t.assignee}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    setExtractedTasks(allTasks)
    setExpandedTaskId(null)
  }

  // ---- 任务编辑 ----
  const updateExtractedTask = (index: number, patch: Partial<Task>) => {
    setExtractedTasks((prev) =>
      prev.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    )
  }

  const deleteExtractedTask = (index: number) => {
    setExtractedTasks((prev) => prev.filter((_, i) => i !== index))
  }

  // ---- 入库 ----
  const handleAddAll = () => {
    setAddingAll(true)
    setTimeout(() => {
      for (const task of extractedTasks) {
        addTask(task)
      }
      setAddingAll(false)
      setExtractedTasks([])
    }, 200)
  }

  const handleAddOne = (index: number) => {
    addTask(extractedTasks[index])
    deleteExtractedTask(index)
  }

  // ---- 派生状态 ----
  const hasContent = rawText.trim().length > 0
  const canExtract = parseStatus === 'done' && selectedAssignees.length > 0
  const taskCount = extractedTasks.length

  // ---- 渲染 ----
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6 max-w-7xl mx-auto">
      {/* ============ 左栏：输入区 ============ */}
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileText className="h-5 w-5" />
              导入聊天记录
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Tab 切换 */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="w-full">
                <TabsTrigger value="upload" className="flex-1">
                  <Upload className="h-4 w-4 mr-1" />
                  上传 TXT 文件
                </TabsTrigger>
                <TabsTrigger value="paste" className="flex-1">
                  <FileText className="h-4 w-4 mr-1" />
                  粘贴聊天记录
                </TabsTrigger>
              </TabsList>

              {/* 上传区 */}
              <TabsContent value="upload">
                <div
                  className={cn(
                    'border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer',
                    dragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50',
                  )}
                  onDragOver={onDragOver}
                  onDragLeave={onDragLeave}
                  onDrop={onDrop}
                  onClick={() => document.getElementById('file-input')?.click()}
                >
                  <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground mb-1">
                    拖拽 .txt 文件到此处，或点击选择文件
                  </p>
                  <p className="text-xs text-muted-foreground">
                    支持 QQ 聊天记录导出的 TXT 格式
                  </p>
                  <input
                    id="file-input"
                    type="file"
                    accept=".txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) handleFile(f)
                    }}
                  />
                </div>

                {/* 文件信息 */}
                {fileName && (
                  <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                    <FileText className="h-4 w-4" />
                    <span className="truncate flex-1">{fileName}</span>
                    <Badge variant="secondary">{fileLineCount} 行</Badge>
                    {parseStatus === 'done' && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                    {parseStatus === 'error' && <AlertCircle className="h-4 w-4 text-red-500" />}
                  </div>
                )}
                {parseError && (
                  <p className="mt-2 text-sm text-red-600">{parseError}</p>
                )}
              </TabsContent>

              {/* 粘贴区 */}
              <TabsContent value="paste">
                <Textarea
                  placeholder={`请粘贴 QQ 聊天记录，支持以下格式：\n\n格式示例1：\n2024-06-20 14:32:10\n张三(123456789)\n下周一之前把项目方案发我\n\n格式示例2：\n张三: 06-15 14:32:10\n下周一之前把项目方案发我\n\n格式示例3：\n张三 2024/06/20 14:32:10\n下周一之前把项目方案发我`}
                  className="h-[300px] font-mono text-xs resize-y"
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {rawText ? `${rawText.split(/\r?\n/).length} 行` : ''}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePasteParse}
                    disabled={!hasContent || parseStatus === 'parsing'}
                  >
                    {parseStatus === 'parsing' ? (
                      <><Loader2 className="h-4 w-4 animate-spin mr-1" /> 解析中…</>
                    ) : (
                      '解析消息'
                    )}
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* 负责人选择 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">选择负责人</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* 解析出的发送人列表 */}
            {availableSenders.length > 0 ? (
              <div>
                <p className="text-xs text-muted-foreground mb-2">
                  已识别 {availableSenders.length} 个发送人，选择需要提取任务的对象：
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {availableSenders.map((name) => {
                    const active = selectedAssignees.includes(name)
                    return (
                      <button
                        key={name}
                        onClick={() => toggleSender(name)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-xs border transition-colors',
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background border-input hover:border-primary/50',
                        )}
                      >
                        {name}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {parseStatus === 'done'
                  ? '未识别到发送人，请检查聊天记录格式'
                  : '请先导入聊天记录'}
              </p>
            )}

            {/* 手动添加 */}
            <div className="flex gap-2">
              <Input
                placeholder="手动输入负责人姓名…"
                className="h-8 text-sm"
                value={manualAssignee}
                onChange={(e) => setManualAssignee(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addManualAssignee()}
              />
              <Button size="sm" variant="outline" onClick={addManualAssignee} disabled={!manualAssignee.trim()}>
                <UserPlus className="h-3.5 w-3.5 mr-1" />
                添加
              </Button>
            </div>

            {/* 已选负责人 */}
            {selectedAssignees.length > 0 && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">已选：</span>
                {selectedAssignees.map((name) => (
                  <Badge key={name} variant="secondary" className="gap-1">
                    {name}
                    <button
                      onClick={() => toggleSender(name)}
                      className="ml-0.5 hover:text-destructive"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            {/* 提取按钮 */}
            <Button
              className="w-full"
              disabled={!canExtract}
              onClick={handleExtract}
            >
              开始提取任务
            </Button>
          </CardContent>
        </Card>

        {/* 解析状态栏 */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
          {parseStatus === 'idle' && '等待导入聊天记录'}
          {parseStatus === 'parsing' && '正在解析消息…'}
          {parseStatus === 'done' && `已解析 ${parsedMessages.length} 条消息，${availableSenders.length} 个发送人`}
          {parseStatus === 'error' && <span className="text-red-500">{parseError || '解析失败'}</span>}
        </div>
      </div>

      {/* ============ 右栏：提取结果 ============ */}
      <div>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">
              提取结果
              {taskCount > 0 && (
                <Badge variant="secondary" className="ml-2">{taskCount} 条</Badge>
              )}
            </CardTitle>
            {taskCount > 0 && (
              <Button size="sm" onClick={handleAddAll} disabled={addingAll}>
                {addingAll ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-1" /> 添加中…</>
                ) : (
                  '全部加入规划'
                )}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {parseStatus === 'idle' && (
              <div className="py-16 text-center text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">请先在左侧导入聊天记录并选择负责人</p>
                <p className="text-xs mt-1 opacity-70">提取的任务将在此处展示</p>
              </div>
            )}

            {parseStatus === 'done' && taskCount === 0 && (
              <div className="py-16 text-center text-muted-foreground">
                <AlertCircle className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">未识别到任务</p>
                <p className="text-xs mt-1 opacity-70">
                  请确认已选择负责人，且聊天内容包含任务关键词（如"提交""截止""请""辛苦"等）
                </p>
              </div>
            )}

            {parseStatus === 'error' && (
              <div className="py-16 text-center text-red-500">
                <AlertCircle className="h-12 w-12 mx-auto mb-3" />
                <p className="text-sm">解析出错</p>
                <p className="text-xs mt-1">{parseError}</p>
              </div>
            )}

            {/* 任务列表 */}
            {extractedTasks.length > 0 && (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {extractedTasks.map((task, idx) => (
                  <TaskCard
                    key={idx}
                    task={task}
                    expanded={expandedTaskId === task.sourceMessage}
                    onToggleExpand={() =>
                      setExpandedTaskId(
                        expandedTaskId === task.sourceMessage ? null : task.sourceMessage,
                      )
                    }
                    onUpdate={(patch) => updateExtractedTask(idx, patch)}
                    onDelete={() => deleteExtractedTask(idx)}
                    onAddOne={() => handleAddOne(idx)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ============================================================
// 单条任务卡片
// ============================================================
function TaskCard({
  task,
  expanded,
  onToggleExpand,
  onUpdate,
  onDelete,
  onAddOne,
}: {
  task: Task
  expanded: boolean
  onToggleExpand: () => void
  onUpdate: (patch: Partial<Task>) => void
  onDelete: () => void
  onAddOne: () => void
}) {
  const priorityCfg = PRIORITY_OPTIONS.find((p) => p.value === task.priority) ?? PRIORITY_OPTIONS[1]

  return (
    <div className="border rounded-lg p-3 space-y-3 text-sm">
      {/* 标题编辑区 */}
      <div className="space-y-1.5">
        <Input
          value={task.title}
          onChange={(e) => onUpdate({ title: e.target.value })}
          className="h-8 text-sm font-medium border-0 px-1 focus-visible:ring-0 bg-transparent"
          placeholder="任务标题…"
        />
        {/* 优先级 + 截止日期行 */}
        <div className="flex items-center gap-2">
          {/* 优先级选择 */}
          <select
            value={task.priority}
            onChange={(e) => onUpdate({ priority: e.target.value as Priority })}
            className={cn('text-xs rounded-full px-2 py-0.5 border cursor-pointer', priorityCfg.color)}
          >
            {PRIORITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          {/* 截止日期 */}
          <Input
            type="date"
            value={task.dueDate && task.dueDate !== '待确认' ? task.dueDate : ''}
            onChange={(e) => onUpdate({ dueDate: e.target.value })}
            className="h-7 w-36 text-xs"
          />
          <span className="text-xs text-muted-foreground">
            {task.assigner} → {task.assignee}
          </span>
        </div>
      </div>

      {/* 操作行 */}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={onAddOne}>
          加入规划
        </Button>
        <Button size="sm" variant="ghost" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
        {/* 原始消息展开 */}
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="ghost" className="text-xs text-muted-foreground ml-auto">
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              溯源
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>原始消息</DialogTitle>
            </DialogHeader>
            <div className="bg-muted/50 rounded-md p-3 text-xs font-mono whitespace-pre-wrap max-h-60 overflow-y-auto">
              {task.sourceMessage}
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* 展开的原文（轻量版） */}
      {expanded && (
        <div className="bg-muted/30 rounded p-2 text-xs text-muted-foreground whitespace-pre-wrap max-h-32 overflow-y-auto">
          {task.sourceMessage}
        </div>
      )}
    </div>
  )
}
