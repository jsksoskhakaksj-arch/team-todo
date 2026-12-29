import { useState, type ReactNode } from 'react'
import { DiscordMarkdown } from './DiscordMarkdown'

// Links inside text: http(s):// or www. The trailing punctuation is not part
// of the link, so "see https://a.com." keeps the full stop outside.
const LINK_RE = /(?:https?:\/\/|www\.)[^\s<>"']+/gi

function trimEnd(url: string) {
  let out = url
  while (/[.,;:!?)\]]$/.test(out)) out = out.slice(0, -1)
  return out
}

/**
 * Short label for a long link, so a long URL does not fill the post.
 * The full address stays in the link and in its tooltip.
 */
function linkLabel(url: string) {
  if (url.length <= 42) return url
  const host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0]
  const tail = url.slice(-10)
  return `${host}/…${tail}`
}

/** Turn plain text into text with clickable links. */
export function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = new RegExp(LINK_RE.source, 'gi')
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const url = trimEnd(m[0])
    if (!url) continue
    if (m.index > last) out.push(text.slice(last, m.index))
    const href = /^www\./i.test(url) ? `https://${url}` : url
    out.push(
      <a
        key={`${m.index}-${url}`}
        className="rich-link"
        href={href}
        title={url}
        target="_blank"
        rel="noreferrer nofollow"
      >
        {linkLabel(url)}
      </a>,
    )
    last = m.index + url.length
    re.lastIndex = last
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Plain text with links and Discord-style markdown, for text inside its own element. */
export function RichText({ text }: { text: string }) {
  return <DiscordMarkdown text={text} />
}

/**
 * Text that folds when it is long. The reader presses "อ่านต่อ" to open it
 * and "ย่อ" to fold it again.
 */
export function ExpandableText({
  text,
  className = '',
  max = 280,
}: {
  text: string
  className?: string
  max?: number
}) {
  const [open, setOpen] = useState(false)
  const long = text.length > max
  // Cut on a word, so the folded text does not end in the middle of a word.
  const folded = long ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text
  return (
    <div className={`expandable ${open ? 'open' : ''}`}>
      <p className={className}>{linkify(open || !long ? text : folded)}</p>
      {long ? (
        <button type="button" className="expand-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? '▲ ย่อ' : '▼ อ่านต่อ'}
        </button>
      ) : null}
    </div>
  )
}
