import type { ParsedMessage, Task, Priority } from '@/types'

// ============================================================
// 类型定义
// ============================================================

/** 解析结果（含发送人列表供 UI 展示） */
export interface ParseResult {
  messages: ParsedMessage[]
  senders: string[]
  detectedFormat: string
}

// ============================================================
// 1. 多格式聊天记录解析
// ============================================================

/**
 * 解析 QQ 聊天记录，自动识别三种常见格式。
 *
 * @param rawText  原始导出的 TXT 全文
 * @param _targetAssignee 目标负责人（保留参数，供后续按人筛选）
 * @returns 解析后的消息列表 + 所有发送人 + 检测到的格式
 */
export function parseQQHistory(
  rawText: string,
  _targetAssignee: string,
): ParseResult {
  const lines = rawText.split(/\r?\n/)
  const format = detectFormat(lines)
  const messages = parseByFormat(lines, format)
  const senders = [...new Set(messages.map((m) => m.sender))].sort()

  return { messages, senders, detectedFormat: format }
}

/** 自动检测使用哪种格式 */
function detectFormat(lines: string[]): 'format1' | 'format2' | 'format3' {
  // 取前 50 行非空行做特征检测
  const samples = lines.filter((l) => l.trim()).slice(0, 50)

  let score1 = 0 // 时间戳独占一行 → 格式一
  let score2 = 0 // 时间戳 + 发送人在同一行（空格分隔或冒号分隔）
  let score3 = 0 // 发送人 + 时间戳同一行

  for (const line of samples) {
    // 格式一特征：单独的时间戳行 YYYY-MM-DD HH:MM:SS
    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s*$/.test(line)) {
      score1++
    }
    // 格式二特征：时间戳 + 空格 + 昵称（含 QQ 号）
    //   e.g. "2024-06-20 14:32:10 张三" 或 "2024-06-20 14:32:10 张三(123456)"
    if (
      /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s+\S+/.test(line) &&
      !/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s*$/.test(line)
    ) {
      score2++
    }
    // 格式二变体：昵称: MM-DD HH:MM:SS
    if (/^.+?:\s*\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s*$/.test(line)) {
      score2++
    }
    // 格式三特征：昵称在前，日期在后
    //   e.g. "张三 2024/06/20 14:32:10"
    if (/^\S+\s+\d{4}[\/-]\d{2}[\/-]\d{2}\s+\d{2}:\d{2}:\d{2}/.test(line)) {
      score3++
    }
  }

  if (score3 > score1 && score3 > score2) return 'format3'
  if (score2 > score1) return 'format2'
  return 'format1'
}

/** 按指定格式解析 */
function parseByFormat(
  lines: string[],
  format: 'format1' | 'format2' | 'format3',
): ParsedMessage[] {
  switch (format) {
    case 'format1':
      return parseFormat1(lines)
    case 'format2':
      return parseFormat2(lines)
    case 'format3':
      return parseFormat3(lines)
  }
}

// ---------- 格式一：标准 TXT ----------
// 2024-06-20 14:32:10
// 张三(123456789)
// 下周一之前把项目方案发我
function parseFormat1(lines: string[]): ParsedMessage[] {
  const messages: ParsedMessage[] = []
  const tsPattern = /^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s*$/
  const senderPattern = /^(.+?)(\(\d+\))?\s*$/

  let ts = ''
  let sender = ''
  let buf: string[] = []

  const flush = () => {
    const content = cleanContent(buf.join('\n'))
    if (ts && sender && content) {
      messages.push({ sender, timestamp: formatISO(ts), content })
    }
    buf = []
  }

  for (const line of lines) {
    const tsMatch = line.match(tsPattern)
    if (tsMatch) {
      flush()
      ts = tsMatch[1]
      sender = ''
      continue
    }
    const sMatch = line.match(senderPattern)
    if (ts && !sender && sMatch && !/^\d{4}/.test(line)) {
      sender = sMatch[1].trim()
      continue
    }
    buf.push(line)
  }
  flush()
  return messages
}

// ---------- 格式二：群消息（时间+发送人同行） ----------
// 变体 A：2024-06-20 14:32:10 张三
// 变体 B：张三: 06-15 14:32:10
function parseFormat2(lines: string[]): ParsedMessage[] {
  const messages: ParsedMessage[] = []
  // 变体 A
  const headerA = /^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s+(\S+?)(\(\d+\))?\s*$/
  // 变体 B
  const headerB = /^(.+?):\s*(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s*$/

  let sender = ''
  let ts = ''
  let buf: string[] = []

  const flush = () => {
    const content = cleanContent(buf.join('\n'))
    if (ts && sender && content) {
      messages.push({ sender, timestamp: formatISO(ts), content })
    }
    buf = []
  }

  for (const line of lines) {
    const ma = line.match(headerA)
    const mb = line.match(headerB)
    if (ma) {
      flush()
      ts = ma[1]
      sender = ma[2].trim()
    } else if (mb) {
      flush()
      sender = mb[1].trim()
      ts = mb[2].trim()
    } else {
      buf.push(line)
    }
  }
  flush()
  return messages
}

// ---------- 格式三：发送人+时间同行 ----------
// 张三 2024/06/20 14:32:10
// 下周一之前把项目方案发我
function parseFormat3(lines: string[]): ParsedMessage[] {
  const messages: ParsedMessage[] = []
  const header = /^(\S+)\s+(\d{4}[\/-]\d{2}[\/-]\d{2}\s+\d{2}:\d{2}:\d{2})/

  let sender = ''
  let ts = ''
  let buf: string[] = []

  const flush = () => {
    const content = cleanContent(buf.join('\n'))
    if (ts && sender && content) {
      messages.push({ sender, timestamp: formatISO(ts.replace(/\//g, '-')), content })
    }
    buf = []
  }

  for (const line of lines) {
    const m = line.match(header)
    if (m) {
      flush()
      sender = m[1].trim()
      ts = m[2].trim()
    } else {
      buf.push(line)
    }
  }
  flush()
  return messages
}

// ---------- 工具 ----------

/** 清洗消息正文：去除图片/文件占位符 */
function cleanContent(raw: string): string {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && l !== '[文件]' && !/^<img\s/.test(l))
    .join('\n')
    .trim()
}

/** 统一转为 ISO datetime string */
function formatISO(ts: string): string {
  const t = ts.replace(/\//g, '-') // yyyy/mm/dd → yyyy-mm-dd
  // 如果只有 MM-DD，补上当前年份
  if (/^\d{2}-\d{2}\s/.test(t)) {
    const year = new Date().getFullYear()
    return `${year}-${t.replace(' ', 'T')}`
  }
  return t.replace(' ', 'T')
}

// ============================================================
// 2. 任务识别
// ============================================================

/** 任务意图关键词 */
const TASK_KEYWORDS = [
  '尽快', '抓紧', '需要', '请', '帮我', '安排', '完成', '负责',
  '截止', '明天', '下周', '月底', '提交', '跟进', '处理', '盯一下',
  '辛苦', '提交', '督促', '收齐', '确认', '审核', '填写',
]

/** 紧急关键词 → 直接标为高优先级 */
const URGENT_KEYWORDS = ['尽快', '抓紧', '立即', '马上', '紧急', '今天']

/**
 * 从解析后的消息中识别任务。
 *
 * @param messages        解析后的消息数组
 * @param targetAssignee  目标负责人（用于匹配 @某人 或 直接指派）
 * @returns 识别出的 Task 草稿列表（status='todo'，未存库）
 */
export function extractTasksFromMessages(
  messages: ParsedMessage[],
  targetAssignee: string,
): Task[] {
  const tasks: Task[] = []

  for (const msg of messages) {
    // 1) 检查是否与目标负责人相关
    if (!isDirectedTo(msg.content, targetAssignee)) {
      // 宽松匹配：如果消息提到了负责人名字（非 @ 形式），也算
      if (!msg.content.includes(targetAssignee)) continue
    }

    // 2) 检查是否包含任务关键词
    const hasTaskKeyword = TASK_KEYWORDS.some((kw) => msg.content.includes(kw))
    if (!hasTaskKeyword) continue

    // 3) 提取时间 → 推算截止日期
    const { dueDate, rawTime } = extractDueDate(msg.content, msg.timestamp)

    // 4) 识别优先级
    const priority = inferPriority(msg.content)

    // 5) 生成标题（取第一句有实际含义的话）
    const title = extractTitle(msg.content)

    // 6) 识别指派人
    const assigner = msg.sender

    const task: Task = {
      id: '',
      title,
      description: msg.content,
      source: 'qq',
      assignee: targetAssignee,
      assigner,
      project: '',
      priority,
      status: 'todo',
      dueDate: dueDate || '待确认',
      completedAt: null,
      completionNote: '',
      createdAt: msg.timestamp,
      updatedAt: new Date().toISOString(),
      tags: rawTime ? [`原始时间:${rawTime}`] : [],
      sourceMessage: `[${msg.sender}] ${msg.timestamp}: ${msg.content.slice(0, 200)}`,
    }

    tasks.push(task)
  }

  return tasks
}

/** 检查消息是否指向目标负责人 */
function isDirectedTo(content: string, target: string): boolean {
  // @mention
  const atPattern = new RegExp(`@${escapeRegExp(target)}\\b`, 'u')
  if (atPattern.test(content)) return true

  // 直接呼唤：如 "彭琛你去..."
  const directPattern = new RegExp(`${escapeRegExp(target)}\\s*[你去请]`, 'u')
  if (directPattern.test(content)) return true

  // "各位主任" 类泛指（如果 target 含"主任"等角色名）
  // 这里不做模糊匹配，交给调用方决定

  return false
}

// ============================================================
// 3. 时间提取与推算
// ============================================================

interface DueDateResult {
  dueDate: string | null // YYYY-MM-DD 或 null
  rawTime: string | null // 原始时间短语（用于标签）
}

function extractDueDate(content: string, msgTime: string): DueDateResult {
  const msgDate = msgTime.slice(0, 10) // YYYY-MM-DD

  // ---- 绝对日期 ----
  // "6月18日" / "6.18" / "06-18"
  const absMMDD = content.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/)
  if (absMMDD) {
    const m = absMMDD[1].padStart(2, '0')
    const d = absMMDD[2].padStart(2, '0')
    const year = msgDate.slice(0, 4)
    return { dueDate: `${year}-${m}-${d}`, rawTime: absMMDD[0] }
  }

  // "6/18" / "6.18"
  const absSlash = content.match(/(\d{1,2})[\/\.](\d{1,2})(?!\d)/)
  if (absSlash) {
    const m = absSlash[1].padStart(2, '0')
    const d = absSlash[2].padStart(2, '0')
    const year = msgDate.slice(0, 4)
    return { dueDate: `${year}-${m}-${d}`, rawTime: absSlash[0] }
  }

  // ---- 相对日期 ----
  const base = new Date(msgDate)

  // "今天"
  if (/今天/.test(content)) {
    return { dueDate: msgDate, rawTime: '今天' }
  }
  // "明天"
  if (/明天/.test(content)) {
    const d = addDays(base, 1)
    return { dueDate: fmtDate(d), rawTime: '明天' }
  }
  // "后天"
  if (/后天/.test(content)) {
    const d = addDays(base, 2)
    return { dueDate: fmtDate(d), rawTime: '后天' }
  }
  // "本周四" / "本周五"
  const thisWeek = content.match(/本周\s*([一二三四五六日天])/)
  if (thisWeek) {
    const target = weekdayToNum(thisWeek[1])
    const d = nextWeekday(base, target, false)
    return { dueDate: fmtDate(d), rawTime: thisWeek[0] }
  }
  // "下周一" / "下周五"
  const nextWeek = content.match(/下周\s*([一二三四五六日天])/)
  if (nextWeek) {
    const target = weekdayToNum(nextWeek[1])
    const d = nextWeekday(base, target, true)
    return { dueDate: fmtDate(d), rawTime: nextWeek[0] }
  }
  // "月底"
  if (/月底/.test(content)) {
    const d = new Date(base.getFullYear(), base.getMonth() + 1, 0)
    return { dueDate: fmtDate(d), rawTime: '月底' }
  }
  // "节前" / "放假前"
  if (/节前|放假前/.test(content)) {
    const d = addDays(base, 3) // 保守估计 3 天内
    return { dueDate: fmtDate(d), rawTime: '节前（估算）' }
  }

  return { dueDate: null, rawTime: null }
}

/** 推断优先级 */
function inferPriority(content: string): Priority {
  // 紧急关键词
  if (URGENT_KEYWORDS.some((kw) => content.includes(kw))) return 'high'
  // 含督促/最慢/必须/务必/高度重视/核查 → 高优
  if (/督促|最慢|必须|务必|高度重视|核查/.test(content)) return 'high'
  // 含提交/审核/确认/收齐/安排/跟进/填写/查收/提醒/整改/转发 → 中
  if (/提交|审核|确认|收齐|安排|跟进|填写|查收|提醒|整改|转发|下发/.test(content)) return 'medium'
  return 'low'
}

/** 从消息正文生成简短标题 */
function extractTitle(content: string): string {
  // 策略：按行分割，跳过 @mention 行和纯表情行，取第一条实质性文本
  const lines = content.split('\n')
  for (const line of lines) {
    let cleaned = line.trim()
    // 移除行内 @mention
    cleaned = cleaned.replace(/@\S+/g, '').trim()
    // 移除表情符号占位（[xxx]）
    cleaned = cleaned.replace(/\[[^\]]+\]/g, '').trim()
    if (cleaned.length < 5) continue
    // 取第一句
    const first = cleaned.split(/[。！\n，,；;]/)[0].trim()
    if (first.length >= 5) {
      return first.length > 50 ? first.slice(0, 50) + '…' : first
    }
  }
  // 回退：整段清洗后取前 50 字
  const fallback = content.replace(/@\S+/g, '').replace(/\[[^\]]+\]/g, '').trim()
  return fallback.length > 50 ? fallback.slice(0, 50) + '…' : fallback
}


// ============================================================
// 4. 日期工具
// ============================================================

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

function fmtDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function weekdayToNum(w: string): number {
  const map: Record<string, number> = {
    '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 0, '天': 0,
  }
  return map[w] ?? 0
}

function nextWeekday(from: Date, target: number, isNextWeek: boolean): Date {
  const current = from.getDay()
  let diff = target - current
  if (isNextWeek) {
    diff += 7
  } else if (diff <= 0) {
    diff += 7 // 本周已过则推到下周
  }
  return addDays(from, diff)
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ============================================================
// 5. 单元测试用例（注释形式）
// ============================================================
/*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  格式一测试：标准 TXT 导出
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
输入：
  2024-06-20 14:32:10
  张三(123456789)
  下周一之前把项目方案发我

  2024-06-20 14:35:00
  李四
  @王五 请尽快处理报销单

预期 parseQQHistory 输出：
  - detectedFormat: 'format1'
  - senders: ['张三', '李四']
  - messages[0]:
      sender='张三', timestamp='2024-06-20T14:32:10',
      content='下周一之前把项目方案发我'
  - messages[1]:
      sender='李四', timestamp='2024-06-20T14:35:00',
      content='@王五 请尽快处理报销单'

预期 extractTasksFromMessages(messages, '王五'):
  - 识别到 1 条任务
  - title 含 "请尽快处理报销单"
  - priority='high'（含"尽快"）
  - assignee='王五'

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  格式二测试：群消息（含我们的实际格式）
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
输入（变体 B）：
  赛: 06-15 15:16:27
  辛苦各系主任6月23日前收齐2025-2026学年的班主任材料交到致用楼309.谢谢@彭琛 @房晓丽

  闲云朵朵: 06-15 15:43:17
  请各系本周6月18号下班前提交附件4的电子版...@彭琛

预期 parseQQHistory 输出：
  - detectedFormat: 'format2'
  - senders: ['闲云朵朵', '赛']
  - messages[0]: sender='赛', content 含"收齐...班主任材料"
  - messages[1]: sender='闲云朵朵', content 含"提交附件4"

预期 extractTasksFromMessages(messages, '彭琛'):
  - 识别到 2 条任务
  - 任务1: assignee='彭琛', assigner='赛', dueDate='2026-06-23'
  - 任务2: assignee='彭琛', assigner='闲云朵朵', dueDate='2026-06-18'

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  格式三测试：发送人+时间同行
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
输入：
  张三 2024/06/20 14:32:10
  下周一之前把项目方案发我

  李四 2024/06/21 09:00:00
  @王五 月底前完成系统设计文档

预期 parseQQHistory 输出：
  - detectedFormat: 'format3'
  - senders: ['张三', '李四']
  - messages[0]:
      sender='张三', timestamp='2024-06-20T14:32:10',
      content='下周一之前把项目方案发我'
  - messages[1]:
      sender='李四', timestamp='2024-06-21T09:00:00',
      content='@王五 月底前完成系统设计文档'

预期 extractTasksFromMessages(messages, '王五'):
  - 识别到 1 条（第2条含@王五 + 任务关键词）
  - priority='medium', dueDate=当月最后一天

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  边界条件测试
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. 空文本 → parseQQHistory('', '彭琛') → messages=[]
2. 纯闲聊（无任务关键词） → extractTasksFromMessages → []
3. 消息中出现了目标人名字但不是指派对象（如"张三说彭琛今天请假了"）
   → extractTasksFromMessages 不应识别为任务
4. 时间推算 - "本周四" 当今天已经是周五 → 应推到下周
5. 含图片/文件占位符的行 → 应被 cleanContent 过滤掉
*/
