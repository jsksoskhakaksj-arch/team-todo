import { type Homework } from './types'

/** Duplicate check for homework notes. */

const DAY = 86_400_000
const WINDOW_DAYS = 30

const clean = (s: string) =>
  (s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\s\p{P}\p{S}]+/gu, '')

function bigrams(s: string) {
  const map = new Map<string, number>()
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2)
    map.set(g, (map.get(g) || 0) + 1)
  }
  return map
}

/** 0..1 similarity. Works for Thai text too, because it compares character pairs. */
export function textSim(a: string, b: string): number {
  const x = clean(a)
  const y = clean(b)
  if (!x || !y) return 0
  if (x === y) return 1
  if (x.length < 2 || y.length < 2) return 0
  const ba = bigrams(x)
  const bb = bigrams(y)
  let overlap = 0
  for (const [g, n] of ba) overlap += Math.min(n, bb.get(g) || 0)
  return (2 * overlap) / (Math.max(1, x.length - 1) + Math.max(1, y.length - 1))
}

/** Homework notes that look like the same task. */
export function findDuplicateHomework(
  list: Homework[],
  input: { title: string; subject: string; desc: string },
  now = Date.now(),
): Homework[] {
  const cutoff = now - WINDOW_DAYS * DAY
  const subject = clean(input.subject)
  return list
    .filter((h) => !h.burningAt && h.createdAt >= cutoff)
    .map((h) => {
      const titleSim = textSim(input.title, h.title)
      const descSim = textSim(input.desc || '', h.desc || '')
      const sameSubject = subject && clean(h.subject) === subject ? 1 : 0
      const score = titleSim * 0.65 + descSim * 0.25 + sameSubject * 0.1
      const match = score >= 0.62
      return { h, match, score }
    })
    .filter((r) => r.match)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((r) => r.h)
}

/** Scroll to an old item and flash it, so the user can see the duplicate. */
export function flashDupeTarget(id: string) {
  window.setTimeout(() => {
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.remove('dupe-flash')
    void (el as HTMLElement).offsetWidth
    el.classList.add('dupe-flash')
    window.setTimeout(() => el.classList.remove('dupe-flash'), 2600)
  }, 120)
}

export interface DupeRow {
  key: string
  title: string
  detail?: string
  meta: string
  onOpen: () => void
}

export function DuplicateWarn({
  heading,
  badge,
  openLabel,
  rows,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  heading: string
  badge: string
  openLabel: string
  rows: DupeRow[]
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="dupe-warn" role="alert">
      <div className="dupe-head">⚠️ {heading}</div>
      {rows.map((r) => (
        <div key={r.key} className="dupe-item">
          <span className="dupe-badge">{badge}</span>
          <strong className="dupe-title">{r.title}</strong>
          {r.detail ? <p className="dupe-detail">{r.detail}</p> : null}
          <small className="dupe-meta">{r.meta}</small>
          <button type="button" className="dupe-open" onClick={r.onOpen}>
            {openLabel} →
          </button>
        </div>
      ))}
      <div className="dupe-foot">
        <button type="button" className="btn" onClick={onCancel}>
          ยกเลิก
        </button>
        <button type="button" className="btn primary" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}
