import { useState, type ReactNode } from 'react'
import { EMOJI_MAP, TIME_FMT } from './markdownEmoji'
import { tryFormat } from './mdTryFormat'
import { CustomEmoji } from './mdEmojiImg'
import { Timestamp } from './mdTime'
import { MAX_DEPTH, ESCAPABLE, trimEndUrl, linkLabel, isUrlStart } from './mdUtils'

export function parseInline(text: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = []
  let buf = ''
  let k = 0
  const key = () => `i${k++}`
  const push = (node: ReactNode) => {
    if (buf) { out.push(buf); buf = '' }
    out.push(node)
  }

  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\n') { push(<br key={key()} />); i++; continue }
    if (ch === '\\' && i + 1 < text.length && ESCAPABLE.includes(text[i + 1])) { buf += text[i + 1]; i += 2; continue }
    if (ch === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1) { push(<code key={key()} className="md-inline-code">{text.slice(i + 1, end)}</code>); i = end + 1; continue }
      buf += ch; i++; continue
    }
    if (ch === '<') {
      const rest = text.slice(i)
      const emoji = /^<(a?):([A-Za-z0-9_]{2,32}):(\d{1,25})>/.exec(rest)
      if (emoji) { push(<CustomEmoji key={key()} animated={emoji[1] === 'a'} name={emoji[2]} id={emoji[3]} />); i += emoji[0].length; continue }
      const ts = /^<t:(-?\d{1,15})(?::([tTdDfFR]))?>/.exec(rest)
      if (ts) { push(<Timestamp key={key()} unix={Number(ts[1])} fmt={ts[2] || 'f'} />); i += ts[0].length; continue }
      const mention = /^<(@!?|@&|#)(\d{1,25})>/.exec(rest)
      if (mention) {
        const kind = mention[1]; const id = mention[2]
        const label = kind === '#' ? `#${id}` : kind === '@&' ? `@&${id}` : `@${id}`
        const cls = kind === '@&' ? 'md-mention role' : kind === '#' ? 'md-mention channel' : 'md-mention'
        push(<span key={key()} className={cls}>{label}</span>); i += mention[0].length; continue
      }
      const auto = /^<(https?:\/\/[^\s<>]+)>/.exec(rest)
      if (auto) { push(<a key={key()} className="md-link" href={auto[1]} target="_blank" rel="noreferrer nofollow">{auto[1]}</a>); i += auto[0].length; continue }
      buf += ch; i++; continue
    }
    if (ch === '[') {
      const m = /^\[([^\]\n]{1,300})\]\((https?:\/\/[^\s()<>]+)\)/.exec(text.slice(i))
      if (m) { push(<a key={key()} className="md-link" href={m[2]} target="_blank" rel="noreferrer nofollow">{parseInline(m[1], depth + 1)}</a>); i += m[0].length; continue }
    }
    if (ch === '*' || ch === '_' || ch === '~' || ch === '|') {
      const hit = tryFormat(text, i, depth, key)
      if (hit) { push(hit.node); i = hit.next; continue }
    }
    if (ch === ':') {
      const m = /^:([a-z0-9_+-]{1,32}):/i.exec(text.slice(i))
      if (m) {
        const e = EMOJI_MAP[m[1].toLowerCase()]
        if (e) { push(<span key={key()} role="img" aria-label={m[1]}>{e}</span>); i += m[0].length; continue }
      }
      buf += ch; i++; continue
    }
    if (ch === '@') {
      const m = /^@(everyone|here)\b/.exec(text.slice(i))
      if (m) { push(<span key={key()} className="md-mention">@{m[1]}</span>); i += m[0].length; continue }
    }
    if ((ch === 'h' || ch === 'H' || ch === 'w' || ch === 'W') && isUrlStart(text, i)) {
      const m = /^(?:https?:\/\/|www\.)[^\s<>]+/i.exec(text.slice(i))
      if (m) {
        const url = trimEndUrl(m[0])
        if (url) {
          const href = /^www\./i.test(url) ? `https://${url}` : url
          push(<a key={key()} className="md-link" href={href} title={url} target="_blank" rel="noreferrer nofollow">{linkLabel(url)}</a>)
          i += url.length; continue
        }
      }
    }
    buf += ch; i++
  }
  if (buf) out.push(buf)
  return out
}
