import type { ReactNode } from 'react'
import { parseInline } from './markdownInline'

export type ListItem = { indent: number; ordered: boolean; text: string }
export type ListNode = { ordered: boolean; items: { text: string; sub?: ListNode }[] }

export function buildList(items: ListItem[]): ListNode {
  const root: ListNode = { ordered: items[0].ordered, items: [] }
  const stack: { indent: number; node: ListNode }[] = [{ indent: items[0].indent, node: root }]
  for (const item of items) {
    while (stack.length > 1 && item.indent < stack[stack.length - 1].indent) stack.pop()
    let top = stack[stack.length - 1]
    if (item.indent > top.indent) {
      const parent = top.node.items[top.node.items.length - 1]
      const sub: ListNode = { ordered: item.ordered, items: [] }
      if (parent) parent.sub = sub
      const entry = { indent: item.indent, node: sub }
      stack.push(entry)
      top = entry
    }
    top.node.items.push({ text: item.text })
  }
  return root
}

export function renderList(node: ListNode, key: () => string): ReactNode {
  const Tag = node.ordered ? 'ol' : 'ul'
  return (
    <Tag key={key()} className="md-list">
      {node.items.map((it, idx) => (
        <li key={idx}>
          {parseInline(it.text)}
          {it.sub ? renderList(it.sub, key) : null}
        </li>
      ))}
    </Tag>
  )
}

export function isBlockStart(line: string) {
  return (
    /^\s*```/.test(line) ||
    /^>>>/.test(line) ||
    /^>\s?/.test(line) ||
    /^# ?#?#?\s+/.test(line) ||
    /^-#\s+/.test(line) ||
    /^\s*(?:[-*]|\d+[.)])\s+/.test(line)
  )
}
