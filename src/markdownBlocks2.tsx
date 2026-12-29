import type { ReactNode } from 'react'
import { parseInline } from './markdownInline'

export function parseBlocks(src: string): ReactNode[] {
  const lines = src.split('\n')
  const out: ReactNode[] = []
  let k = 0
  const key = () => `b${k++}`
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const head = /^#\s+(.+)$/.exec(line)
    if (head) {
      out.push(<h1 key={key()}>{parseInline(head[2])}</h1>)
      i++; continue
    }
    i++
  }
  return out
}
