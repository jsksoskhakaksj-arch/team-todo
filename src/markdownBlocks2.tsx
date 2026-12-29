import type { ReactNode } from 'react'
import { parseInline } from './markdownInline'
import { highlightCode } from './markdownHighlight'
import { buildList, renderList, isBlockStart } from './mdList'

export function parseBlocks(src: string): ReactNode[] {
  const lines = src.split('\n')
  const out: ReactNode[] = []
  let k = 0
  const key = () => `b${k++}`
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const fence = /^\s*```\s*([A-Za-z0-9_+#.-]*)\s*$/.exec(line)
    if (fence) {
      const lang = fence[1].toLowerCase()
      const code: string[] = []
      i++
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { code.push(lines[i]); i++ }
      if (i < lines.length) i++
      out.push(<pre key={key()} className="md-pre"><code>{highlightCode(code.join('\n'), lang)}</code></pre>)
      continue
    }
    const deepQuote = /^>>>\s?(.*)$/.exec(line)
    if (deepQuote) {
      const rest = [deepQuote[1], ...lines.slice(i + 1)].join('\n').trimEnd()
      out.push(<blockquote key={key()} className="md-quote">{parseInline(rest)}</blockquote>)
      i = lines.length
      continue
    }
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i]) && !/^>>>/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      out.push(<blockquote key={key()} className="md-quote">{parseInline(quoteLines.join('\n'))}</blockquote>)
      continue
    }
    return out
}
