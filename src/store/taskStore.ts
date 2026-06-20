import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Task, TaskFilter, Priority, TaskStatus, BackupData, DailySnapshot, Project, SearchResult } from '@/types'

// ----------------------------------------------------------
// 工具函数
// ----------------------------------------------------------
const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()

// ----------------------------------------------------------
// Store 接口
// ----------------------------------------------------------
interface TaskStore {
  // 数据
  tasks: Task[]

  // 增删改查
  addTask: (input: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) => void
  updateTask: (id: string, patch: Partial<Task>) => void
  deleteTask: (id: string) => void
  getTaskById: (id: string) => Task | undefined

  // 批量操作
  importTasks: (tasks: Task[]) => void

  // 筛选
  filterTasks: (filter: TaskFilter) => Task[]
  getTasksByAssignee: (assignee: string) => Task[]
  getTasksByProject: (project: string) => Task[]
  getTasksByStatus: (status: TaskStatus) => Task[]

  // 导入导出
  exportToJSON: () => string
  importFromJSON: (json: string) => { success: boolean; count: number; error?: string }

  // 统计
  getStats: () => {
    total: number
    todo: number
    inProgress: number
    done: number
    overdue: number
  }

  // 每日工作日志（key: YYYY-MM-DD）
  dailyLogs: Record<string, string>
  setDailyLog: (date: string, content: string) => void
  getDailyLog: (date: string) => string

  // 按日期筛选任务
  getTasksByDate: (date: string) => Task[]

  // 每日快照
  snapshots: DailySnapshot[]
  saveSnapshot: (date: string) => DailySnapshot
  getSnapshot: (date: string) => DailySnapshot | undefined

  // 项目管理
  projects: Project[]
  addProject: (input: { name: string; color: string }) => void
  updateProject: (id: string, patch: Partial<Project>) => void
  archiveProject: (id: string) => void
  getProjects: () => Project[]

  // 全局搜索
  search: (keyword: string) => SearchResult[]
}

// ----------------------------------------------------------
// Store 实现
// ----------------------------------------------------------
export const useTaskStore = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],

      // -------- 增 --------
      addTask: (input) => {
        const ts = now()
        const task: Task = {
          ...input,
          id: uid(),
          createdAt: ts,
          updatedAt: ts,
        }
        set((s) => ({ tasks: [...s.tasks, task] }))
      },

      // -------- 改 --------
      updateTask: (id, patch) => {
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id ? { ...t, ...patch, updatedAt: now() } : t,
          ),
        }))
      },

      // -------- 删 --------
      deleteTask: (id) => {
        set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }))
      },

      // -------- 查 --------
      getTaskById: (id) => get().tasks.find((t) => t.id === id),

      // -------- 批量导入 --------
      importTasks: (incoming) => {
        set((s) => {
          const existingIds = new Set(s.tasks.map((t) => t.id))
          const fresh = incoming.filter((t) => !existingIds.has(t.id))
          return { tasks: [...s.tasks, ...fresh] }
        })
      },

      // -------- 筛选 --------
      filterTasks: (filter) => {
        let result = [...get().tasks]
        if (filter.assignee) {
          result = result.filter((t) => t.assignee === filter.assignee)
        }
        if (filter.project) {
          result = result.filter((t) => t.project === filter.project)
        }
        if (filter.status) {
          result = result.filter((t) => t.status === filter.status)
        }
        if (filter.priority) {
          result = result.filter((t) => t.priority === filter.priority)
        }
        if (filter.keyword) {
          const kw = filter.keyword.toLowerCase()
          result = result.filter(
            (t) =>
              t.title.toLowerCase().includes(kw) ||
              t.description.toLowerCase().includes(kw),
          )
        }
        // 默认按截止日期 + 优先级排序
        result.sort(byUrgency)
        return result
      },

      getTasksByAssignee: (assignee) =>
        get().tasks.filter((t) => t.assignee === assignee).sort(byUrgency),

      getTasksByProject: (project) =>
        get().tasks.filter((t) => t.project === project).sort(byUrgency),

      getTasksByStatus: (status) =>
        get().tasks.filter((t) => t.status === status).sort(byUrgency),

      // -------- 导入导出 --------
      exportToJSON: () => {
        const data: BackupData = {
          version: 1,
          exportedAt: now(),
          tasks: get().tasks,
        }
        return JSON.stringify(data, null, 2)
      },

      importFromJSON: (json) => {
        try {
          const data = JSON.parse(json) as BackupData
          if (!data.version || !Array.isArray(data.tasks)) {
            return { success: false, count: 0, error: '文件格式不正确' }
          }
          get().importTasks(data.tasks)
          return { success: true, count: data.tasks.length }
        } catch (e) {
          return {
            success: false,
            count: 0,
            error: e instanceof Error ? e.message : 'JSON 解析失败',
          }
        }
      },

      // -------- 统计 --------
      getStats: () => {
        const { tasks } = get()
        const today = new Date().toISOString().slice(0, 10)
        return {
          total: tasks.length,
          todo: tasks.filter((t) => t.status === 'todo').length,
          inProgress: tasks.filter((t) => t.status === 'in_progress').length,
          done: tasks.filter((t) => t.status === 'done').length,
          overdue: tasks.filter(
            (t) => t.status !== 'done' && t.dueDate && t.dueDate < today,
          ).length,
        }
      },

      // -------- 每日工作日志 --------
      dailyLogs: {},

      setDailyLog: (date, content) => {
        set((s) => ({
          dailyLogs: { ...s.dailyLogs, [date]: content },
        }))
      },

      getDailyLog: (date) => get().dailyLogs[date] || '',

      // -------- 按日期筛选任务 --------
      getTasksByDate: (date) => {
        return get().tasks.filter((t) => {
          const created = t.createdAt.slice(0, 10)
          const updated = t.updatedAt.slice(0, 10)
          return created === date || updated === date
        }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      },

      // -------- 每日快照 --------
      snapshots: [],

      saveSnapshot: (date) => {
        const { tasks, dailyLogs } = get()
        const today = date
        const stats = {
          total: tasks.length,
          todo: tasks.filter((t) => t.status === 'todo').length,
          inProgress: tasks.filter((t) => t.status === 'in_progress').length,
          done: tasks.filter((t) => t.status === 'done').length,
          overdue: tasks.filter(
            (t) => t.status !== 'done' && t.dueDate && t.dueDate < today,
          ).length,
        }
        const snapshot: DailySnapshot = {
          date,
          createdAt: now(),
          taskIds: tasks.map((t) => t.id),
          stats,
          log: dailyLogs[date] || '',
        }
        set((s) => {
          const filtered = s.snapshots.filter((sn) => sn.date !== date)
          return { snapshots: [...filtered, snapshot] }
        })
        return snapshot
      },

      getSnapshot: (date) => get().snapshots.find((sn) => sn.date === date),

      // -------- 项目管理 --------
      projects: [],

      addProject: (input) => {
        const project: Project = {
          id: uid(),
          name: input.name,
          color: input.color,
          archived: false,
          createdAt: now(),
        }
        set((s) => ({ projects: [...s.projects, project] }))
      },

      updateProject: (id, patch) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === id ? { ...p, ...patch } : p,
          ),
        }))
      },

      archiveProject: (id) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === id ? { ...p, archived: !p.archived } : p,
          ),
        }))
      },

      getProjects: () => get().projects.filter((p) => !p.archived),

      // -------- 全局搜索 --------
      search: (keyword) => {
        const kw = keyword.toLowerCase()
        if (!kw) return []
        const results: SearchResult[] = []
        for (const task of get().tasks) {
          const matchTitle = task.title.toLowerCase().includes(kw)
          const matchDesc = task.description.toLowerCase().includes(kw)
          const matchAssignee = task.assignee.toLowerCase().includes(kw)
          const matchProject = task.project.toLowerCase().includes(kw)

          if (matchTitle) results.push({ task, matchField: 'title', matchText: task.title })
          else if (matchDesc) results.push({ task, matchField: 'description', matchText: task.description })
          else if (matchAssignee) results.push({ task, matchField: 'assignee', matchText: task.assignee })
          else if (matchProject) results.push({ task, matchField: 'project', matchText: task.project })
        }
        return results.slice(0, 30) // 最多 30 条结果
      },
    }),
    {
      name: 'task-planner-storage', // localStorage key
    },
  ),
)

// ----------------------------------------------------------
// 排序：优先级高 → 截止日期近 → 创建时间新
// ----------------------------------------------------------
const priorityOrder: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
}

function byUrgency(a: Task, b: Task): number {
  const pa = priorityOrder[a.priority]
  const pb = priorityOrder[b.priority]
  if (pa !== pb) return pa - pb
  if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate)
  return b.createdAt.localeCompare(a.createdAt)
}
