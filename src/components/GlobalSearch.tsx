import { useState, useRef, useEffect } from 'react'
import { Search, X, CornerDownRight } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/utils/cn'
import { useTaskStore } from '@/store/taskStore'
import type { SearchResult } from '@/types'

interface GlobalSearchProps {
  onNavigateToTask?: (taskId: string) => void
}

export default function GlobalSearch({ onNavigateToTask }: GlobalSearchProps) {
  const { search } = useTaskStore()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [open, setOpen] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // 搜索
  useEffect(() => {
    if (!query.trim()) {
      setResults([])
      setOpen(false)
      return
    }
    const r = search(query)
    setResults(r)
    setOpen(r.length > 0)
    setSelectedIdx(0)
  }, [query, search])

  // 点击外部关闭
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // 键盘导航
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIdx((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIdx((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && results[selectedIdx]) {
      onNavigateToTask?.(results[selectedIdx].task.id)
      setOpen(false)
      setQuery('')
    } else if (e.key === 'Escape') {
      setOpen(false)
      inputRef.current?.blur()
    }
  }

  const highlight = (text: string, keyword: string) => {
    if (!keyword) return text
    const idx = text.toLowerCase().indexOf(keyword.toLowerCase())
    if (idx === -1) return text
    return (
      <>
        {text.slice(0, idx)}
        <mark className="bg-yellow-200 text-yellow-900 rounded-sm px-0.5">{text.slice(idx, idx + keyword.length)}</mark>
        {text.slice(idx + keyword.length)}
      </>
    )
  }

  const FIELD_LABEL: Record<SearchResult['matchField'], string> = {
    title: '标题',
    description: '描述',
    assignee: '负责人',
    project: '项目',
  }

  return (
    <div ref={containerRef} className="relative w-64">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          placeholder="搜索任务…"
          className="h-8 pl-8 pr-8 text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => query.trim() && results.length > 0 && setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {query && (
          <button
            onClick={() => { setQuery(''); setOpen(false) }}
            className="absolute right-2 top-1/2 -translate-y-1/2"
          >
            <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
          </button>
        )}
      </div>

      {/* 结果下拉 */}
      {open && (
        <div className="absolute top-full mt-1 left-0 right-0 z-50 bg-card border rounded-lg shadow-lg max-h-80 overflow-y-auto">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-xs text-muted-foreground text-center">无匹配结果</p>
          ) : (
            <>
              <p className="px-3 py-1.5 text-xs text-muted-foreground border-b">{results.length} 条结果</p>
              {results.map((r, i) => (
                <button
                  key={r.task.id}
                  className={cn(
                    'w-full text-left px-3 py-2 hover:bg-muted transition-colors text-sm',
                    i === selectedIdx && 'bg-muted',
                  )}
                  onClick={() => {
                    onNavigateToTask?.(r.task.id)
                    setOpen(false)
                    setQuery('')
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      'w-1.5 h-1.5 rounded-full shrink-0',
                      r.task.status === 'done' ? 'bg-green-500' : r.task.status === 'in_progress' ? 'bg-blue-500' : 'bg-muted-foreground',
                    )} />
                    <span className="flex-1 truncate">{highlight(r.task.title, query)}</span>
                    <Badge variant="outline" className="text-xs shrink-0">{FIELD_LABEL[r.matchField]}</Badge>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                    <span>{r.task.assignee}</span>
                    {r.task.project && <span>· {r.task.project}</span>}
                    <CornerDownRight className="h-3 w-3 ml-auto" />
                  </div>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
