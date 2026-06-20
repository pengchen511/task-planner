/** localStorage 操作工具，统一前缀 + try/catch 容错 */

const PREFIX = 'task-planner:'

// --------------------------------------------------
// 基础读写
// --------------------------------------------------
export function getItem<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch (e) {
    console.warn(`[storage] 读取 ${key} 失败:`, e)
    return null
  }
}

export function setItem<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch (e) {
    console.error(`[storage] 写入 ${key} 失败:`, e)
    // 可能 QuotaExceeded，尝试清理旧数据
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      console.warn('[storage] localStorage 配额不足')
    }
  }
}

export function removeItem(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch (e) {
    console.warn(`[storage] 删除 ${key} 失败:`, e)
  }
}

// --------------------------------------------------
// 数据导出导入
// --------------------------------------------------
export interface ExportPayload {
  version: 2
  exportedAt: string
  tasks: unknown[]
  projects: unknown[]
  dailyLogs: Record<string, string>
  snapshots: unknown[]
}

/** 导出全部数据为 JSON 字符串 */
export function exportData(payload: ExportPayload): string {
  return JSON.stringify(payload, null, 2)
}

/** 从备份文件合并恢复数据（返回解析后的 payload） */
export function importData(json: string): { success: boolean; data?: ExportPayload; error?: string } {
  try {
    const data = JSON.parse(json) as ExportPayload
    if (!data.version || !Array.isArray(data.tasks)) {
      return { success: false, error: '备份文件格式不正确（缺少 version 或 tasks 字段）' }
    }
    if (data.version > 2) {
      return { success: false, error: `备份文件版本(${data.version})高于当前支持版本(2)` }
    }
    return { success: true, data }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'JSON 解析失败' }
  }
}

// --------------------------------------------------
// 备份文件下载
// --------------------------------------------------
export function downloadJSON(filename: string, jsonString: string): void {
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
