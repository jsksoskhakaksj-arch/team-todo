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
    const inlineFence = /^\s*```\s*([A-Za-z0-9_+#.-]*)[ \t]+(.+?)\s*```\s*$/.exec(line)
    if (inlineFence) {
      out.push(<pre key={key()} className="md-pre"><code>{highlightCode(inlineFence[2], inlineFence[1].toLowerCase())}</code></pre>)
      i++; continue
    }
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
    // subtext
    const sub = /^-#\s+(.+)$/.exec(line)
    if (sub) {
      out.push(<div key={key()} className="md-subtext">{parseInline(sub[1])}</div>)
      i++; continue
    }
    // headings
    const trimmed = line.trimStart()
    let level = 0
    while (level < 3 && trimmed[level] === '#') level++
    if (level >= 1 && trimmed[level] === ' ' && trimmed.length > level + 1) {
      const content = parseInline(trimmed.slice(level + 1))
      out.push(
        level === 1 ? (
          <h1 key={key()} className="md-h">
            {content}
          </h1>
        ) : level === 2 ? (
          <h2 key={key()} className="md-h">
            {content}
          </h2>
        ) : (
          <h3 key={key()} className="md-h">
            {content}
          </h3>
        )
      )
      i++
      continue
    }
    if (/^\s*(?:[-*]|\d+[.)])\s+/.test(line)) {
      const items: any[] = []
      while (i < lines.length) {
        const m = /^(\s*)([-*]|\d+[.)])\s+(.+)$/.exec(lines[i])
        if (!m) break
        items.push({ indent: m[1].replace(/\t/g, '  ').length, ordered: /\d/.test(m[2]), text: m[3] })
        i++
      }
      out.push(renderList(buildList(items), key))
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(lines[i]); i++
    }
    if (para.length === 0) { para.push(lines[i]); i++ }
    out.push(<p key={key()} className="md-p">{parseInline(para.join('\n'))}</p>)
  }
  return out
}
