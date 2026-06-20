import type { ParsedMessage } from '@/types'

/**
 * QQ 聊天记录解析器
 *
 * 支持的格式示例：
 *   闲云朵朵: 06-15 15:43:17
 *   请各系本周6月18号下班前提交附件4的电子版...
 *
 * 每行格式：<发送人>: <MM-DD HH:MM:SS>
 * 消息正文在下一行
 */
export function parseQQChatLog(text: string): ParsedMessage[] {
  const messages: ParsedMessage[] = []
  const lines = text.split('\n')
  let currentSender = ''
  let currentTimestamp = ''
  let contentBuffer: string[] = []

  // 消息头正则：昵称: MM-DD HH:MM:SS
  const headerPattern = /^(.+?):\s*(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s*$/

  const flush = () => {
    const content = contentBuffer
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n')
      // 去除纯图片/文件标记行
      .replace(/^\[文件\]$/gm, '')
      .replace(/^<img src="[^"]+" \/>$/gm, '')
      .trim()

    if (
      currentSender &&
      currentTimestamp &&
      content.length > 0
    ) {
      // 构造完整日期：根据消息中的 MM-DD 结合当前年份填充
      const [month, day, time] = currentTimestamp.split(/[\s]+/)
      const year = new Date().getFullYear()
      const isoString = `${year}-${month}-${day}T${time}`

      messages.push({
        sender: currentSender,
        timestamp: isoString,
        content,
      })
    }

    contentBuffer = []
  }

  for (const line of lines) {
    const match = line.match(headerPattern)
    if (match) {
      // 遇到新消息头 → 把上一条先 flush
      flush()
      currentSender = match[1].trim()
      currentTimestamp = match[2].trim()
    } else {
      contentBuffer.push(line)
    }
  }

  // 最后一条
  flush()

  return messages
}

/**
 * 从消息中提取 @mention 的用户列表（如 @彭琛）
 */
export function extractMentions(text: string): string[] {
  const pattern = /@([^\s@,，]+)/g
  const matches = [...text.matchAll(pattern)]
  return [...new Set(matches.map((m) => m[1]))]
}
