export type Priority = 'high' | 'medium' | 'low'

export type Task = {
  id: string
  due: string // yyyy-mm-dd, empty = no date
  priority: Priority
  what: string
  who: string
  inProgress: boolean
  done: boolean
  createdAt: number
  by?: string
}

export type Board = {
  id: string
  name: string
  notes: string
  tasks: Task[]
}

export type Member = {
  id: string
  name: string
  color: string
  self?: boolean
}

export type Status = 'connecting' | 'live' | 'offline'

export const PRIORITIES: Priority[] = ['high', 'medium', 'low']

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'HIGH',
  medium: 'MEDIUM',
  low: 'LOW',
}

const PALETTE = ['#e5341f', '#1f7a4d', '#c98a2e', '#2f5fa8', '#8a3fa0', '#0f7c86', '#b23a63']

export function colorFor(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export function formatDue(iso: string) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return '—'
  return `${m}/${d}`
}
