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
    const sub = /^-#\s+(.+)$/.exec(line)
    if (sub) {
      out.push(<div key={key()} className="md-subtext">{parseInline(sub[1])}</div>)
      i++; continue
    }
    i++
  }
  return out
}
