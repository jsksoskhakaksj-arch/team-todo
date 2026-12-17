import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChatMessage, Post, Workspace } from './types'

export type NotifKind = 'message' | 'post'

export interface Notif {
  id: string
  kind: NotifKind
  author: string
  text: string
  /** Direct message: open the chat with this person. */
  peer?: string
  createdAt: number
  read: boolean
}

interface Entry {
  id: string
  kind: NotifKind
  author: string
  text: string
  peer?: string
  createdAt: number
}

interface Stored {
  known: string[]
  list: Notif[]
}

const MAX_LIST = 40
const MAX_KNOWN = 600
const DESKTOP_KEY = 'todo-notify-desktop'
const storeKey = (boardId: string) => `todo-notifs-${boardId}`

function load(boardId: string): Stored | null {
  try {
    const raw = localStorage.getItem(storeKey(boardId))
    if (!raw) return null
    const v = JSON.parse(raw)
    if (!v || !Array.isArray(v.known) || !Array.isArray(v.list)) return null
    return {
      known: v.known.filter((x: unknown) => typeof x === 'string'),
      list: v.list.filter((x: any) => x && typeof x.id === 'string' && (x.kind === 'message' || x.kind === 'post')),
    }
  } catch {
    return null
  }
}

function save(boardId: string, known: Set<string>, list: Notif[]) {
  try {
    localStorage.setItem(storeKey(boardId), JSON.stringify({ known: [...known], list }))
  } catch {
    /* storage full or blocked: notifications still work for this session */
  }
}

function clip(text: string, max = 110) {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? clean.slice(0, max - 1) + '…' : clean
}

function chatBody(m: ChatMessage) {
  if (m.text) return m.text
  if (m.audio) return '🎤 Voice message'
  if (m.image) return '🖼 Photo'
  if (m.files && m.files.length) return '📎 ' + m.files[0].name
  return ''
}

function postBody(p: Post) {
  if (p.text) return p.text
  if (p.image) return '🖼 Photo'
  if (p.files && p.files.length) return '📎 ' + p.files[0].name
  return ''
}

/** Chat messages for me (team room + direct) and community posts by other people. */
function collect(board: Workspace, me: string, userId: string): Entry[] {
  const out: Entry[] = []
  const own = (x: { author?: string; authorId?: string }) =>
    x.authorId ? x.authorId === userId : x.author === me
  for (const m of board.chat || []) {
    if (!m || own(m)) continue
    if (m.to && m.to !== me) continue
    const body = chatBody(m)
    if (!body) continue
    out.push({
      id: 'chat:' + m.id,
      kind: 'message',
      author: m.author || 'GUEST',
      text: clip(body),
      peer: m.to === me ? m.author : undefined,
      createdAt: m.createdAt || 0,
    })
  }
  for (const p of board.posts || []) {
    if (!p || own(p)) continue
    const body = postBody(p)
    if (!body) continue
    out.push({
      id: 'post:' + p.id,
      kind: 'post',
      author: p.author || 'GUEST',
      text: clip(body),
      createdAt: p.createdAt || 0,
    })
  }
  return out
}

export function useNotifications({
  boardId,
  board,
  me,
  userId,
  onNew,
}: {
  boardId: string
  board: Workspace | null
  me: string
  userId: string
  onNew?: (n: Notif) => void
}) {
  const [list, setList] = useState<Notif[]>(() => load(boardId)?.list || [])
  const [desktopOn, setDesktopOn] = useState(() => {
    try {
      return localStorage.getItem(DESKTOP_KEY) === '1'
    } catch {
      return false
    }
  })
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  )

  const knownRef = useRef<Set<string> | null>(null)
  const listRef = useRef<Notif[]>(list)
  const boardRef = useRef(boardId)
  const desktopRef = useRef(desktopOn)
  const onNewRef = useRef(onNew)
  desktopRef.current = desktopOn
  onNewRef.current = onNew

  // Board changed: read the saved notifications and the list of items already seen.
  useEffect(() => {
    boardRef.current = boardId
    const stored = load(boardId)
    knownRef.current = stored ? new Set(stored.known) : null
    listRef.current = stored?.list || []
    setList(listRef.current)
  }, [boardId])

  useEffect(() => {
    if (!board) return
    const items = collect(board, me, userId)
    const known = knownRef.current
    if (!known) {
      // First visit on this device: remember what is already here, do not alert on old items.
      knownRef.current = new Set(items.map((i) => i.id))
      save(boardId, knownRef.current, listRef.current)
      return
    }
    const fresh = items.filter((i) => !known.has(i.id))
    if (fresh.length === 0) return
    for (const i of items) known.add(i.id)
    let keep = known
    if (known.size > MAX_KNOWN) {
      keep = new Set([...known].slice(-MAX_KNOWN))
      knownRef.current = keep
    }
    fresh.sort((a, b) => a.createdAt - b.createdAt)
    const added: Notif[] = fresh.map((e) => ({ ...e, read: false }))
    const next = [...added.slice().reverse(), ...listRef.current].slice(0, MAX_LIST)
    listRef.current = next
    setList(next)
    save(boardId, keep, next)

    const newest = added[added.length - 1]
    onNewRef.current?.(newest)
    if (
      desktopRef.current &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      document.hidden
    ) {
      try {
        const title = newest.kind === 'message' ? `💬 ${newest.author}` : `📝 ${newest.author}`
        new Notification(title, { body: newest.text, tag: newest.id })
      } catch {
        /* browser refused the alert: the in-app list still shows it */
      }
    }
  }, [board, boardId, me, userId])

  const update = useCallback((fn: (prev: Notif[]) => Notif[]) => {
    const next = fn(listRef.current)
    listRef.current = next
    setList(next)
    save(boardRef.current, knownRef.current || new Set(), next)
  }, [])

  const markRead = useCallback(
    (id: string) => update((p) => p.map((n) => (n.id === id && !n.read ? { ...n, read: true } : n))),
    [update],
  )
  const markAllRead = useCallback(
    () => update((p) => p.map((n) => (n.read ? n : { ...n, read: true }))),
    [update],
  )
  const remove = useCallback((id: string) => update((p) => p.filter((n) => n.id !== id)), [update])
  const clearAll = useCallback(() => update(() => []), [update])

  const toggleDesktop = useCallback(async () => {
    if (typeof Notification === 'undefined') return
    if (desktopRef.current) {
      desktopRef.current = false
      setDesktopOn(false)
      try {
        localStorage.setItem(DESKTOP_KEY, '0')
      } catch {}
      return
    }
    let perm = Notification.permission
    if (perm === 'default') {
      try {
        perm = await Notification.requestPermission()
      } catch {}
    }
    setPermission(perm)
    if (perm === 'granted') {
      desktopRef.current = true
      setDesktopOn(true)
      try {
        localStorage.setItem(DESKTOP_KEY, '1')
      } catch {}
    }
  }, [])

  const unread = useMemo(() => list.filter((n) => !n.read).length, [list])

  return { list, unread, markRead, markAllRead, remove, clearAll, desktopOn, permission, toggleDesktop }
}
