// ============================================================
// 核心数据类型定义
// ============================================================

/** 任务优先级 */
export type Priority = 'high' | 'medium' | 'low'

/** 任务状态 */
export type TaskStatus = 'todo' | 'in_progress' | 'done'

/** 任务来源 */
export type TaskSource = 'qq' | 'manual'

// ----------------------------------------------------------
// 任务实体
// ----------------------------------------------------------
export interface Task {
  /** 唯一标识 */
  id: string
  /** 任务标题（简短摘要） */
  title: string
  /** 详细描述 */
  description: string
  /** 来源：qq=聊天记录解析, manual=手动创建 */
  source: TaskSource
  /** 负责人 */
  assignee: string
  /** 指派人（谁布置的） */
  assigner: string
  /** 所属项目/群组 */
  project: string
  /** 优先级 */
  priority: Priority
  /** 状态 */
  status: TaskStatus
  /** 截止日期（ISO date string, YYYY-MM-DD） */
  dueDate: string
  /** 实际完成时间（ISO datetime string） */
  completedAt: string | null
  /** 完成说明 */
  completionNote: string
  /** 创建时间 */
  createdAt: string
  /** 最后更新时间 */
  updatedAt: string
  /** 标签 */
  tags: string[]
  /** 原始消息片段（溯源用） */
  sourceMessage: string
}

// ----------------------------------------------------------
// 解析后的 QQ 消息
// ----------------------------------------------------------
export interface ParsedMessage {
  /** 发送人昵称 */
  sender: string
  /** 发送时间（ISO datetime string） */
  timestamp: string
  /** 消息文本内容（已去除图片/文件标记） */
  content: string
}

// ----------------------------------------------------------
// 筛选条件
// ----------------------------------------------------------
export interface TaskFilter {
  assignee?: string
  project?: string
  status?: TaskStatus
  priority?: Priority
  keyword?: string
}

// ----------------------------------------------------------
// 项目 / 负责人分组汇总
// ----------------------------------------------------------
export interface GroupedSummary {
  name: string
  total: number
  todo: number
  tasks: Task[]
}

// ----------------------------------------------------------
// 每日工作日志
// ----------------------------------------------------------
export interface DailyLog {
  date: string
  content: string
  updatedAt: string
}

// ----------------------------------------------------------
// 每日进度快照
// ----------------------------------------------------------
export interface DailySnapshot {
  date: string
  createdAt: string
  taskIds: string[]
  stats: {
    total: number
    todo: number
    inProgress: number
    done: number
    overdue: number
  }
  log: string
}

// ----------------------------------------------------------
// 项目实体
// ----------------------------------------------------------
export interface Project {
  id: string
  name: string
  color: string     // hex color like "#3b82f6"
  archived: boolean
  createdAt: string
}

// ----------------------------------------------------------
// 全局搜索结果
// ----------------------------------------------------------
export interface SearchResult {
  task: Task
  matchField: 'title' | 'description' | 'assignee' | 'project'
  matchText: string
}

// ----------------------------------------------------------
// Store 的导入导出格式
// ----------------------------------------------------------
export interface BackupData {
  version: 1
  exportedAt: string
  tasks: Task[]
}
