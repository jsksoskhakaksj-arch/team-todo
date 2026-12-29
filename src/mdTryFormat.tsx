import type { ReactNode } from 'react'
import { parseInline } from './markdownInline'

const MAX_DEPTH = 6

type FormatHit = { node: ReactNode; next: number }

export function tryFormat(text: string, start: number, depth: number, key: () => string): FormatHit | null {
  if (depth >= MAX_DEPTH) return null
  const ch = text[start]
  let delims: string[]
  if (ch === '*') delims = ['***', '**', '*']
  else if (ch === '_') delims = ['___', '__', '_']
  else if (ch === '~') delims = ['~~']
  else if (ch === '|') delims = ['||']
  else return null

  for (const d of delims) {
    if (!text.startsWith(d, start)) continue
    if ((d === '_' || d === '__') && start > 0 && /[\p{L}\p{N}]/u.test(text[start - 1])) continue
    const from = start + d.length
    let pos = from
    while (pos <= text.length) {
      const idx = text.indexOf(d, pos)
      if (idx === -1) break
      const content = text.slice(from, idx)
      const okContent = content.length > 0 && !/^\s|\s$/.test(content) && !content.includes('\n\n')
      const after = text[idx + d.length] ?? ''
      const badAfter = (d === '_' || d === '__') && /[\p{L}\p{N}]/u.test(after)
      if (okContent && !badAfter) {
        const inner = parseInline(content, depth + 1)
        let node: ReactNode
        if (d === '***') node = <strong key={key()}><em>{inner}</em></strong>
        else if (d === '___') node = <u key={key()}><em>{inner}</em></u>
        else if (d === '**') node = <strong key={key()}>{inner}</strong>
        else if (d === '__') node = <u key={key()}>{inner}</u>
        else if (d === '~~') node = <del key={key()}>{inner}</del>
        else if (d === '||') node = <span key={key()} className="md-spoiler" tabIndex={0}>{inner}</span>
        else node = <em key={key()}>{inner}</em>
        return { node, next: idx + d.length }
      }
      pos = idx + d.length
    }
  }
  return null
}
