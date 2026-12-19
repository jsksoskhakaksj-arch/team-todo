import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChatMessage, Homework, Post, Workspace } from './types'
import { subscribePush, unsubscribePush } from './push'

export type NotifKind = 'message' | 'post' | 'homework'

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
  v?: number
  known: string[]
  list: Notif[]
}

const MAX_LIST = 60
const MAX_KNOWN = 900
const STORE_VERSION = 2
const DESKTOP_KEY = 'todo-notify-desktop'
const ASK_KEY = 'todo-notify-asked'
const storeKey = (boardId: string) => `todo-notifs-${boardId}`

function load(boardId: string): Stored | null {
  try {
    const raw = localStorage.getItem(storeKey(boardId))
    if (!raw) return null
    const v = JSON.parse(raw)
    if (!v || !Array.isArray(v.known) || !Array.isArray(v.list)) return null
    return {
      v: Number(v.v) || 1,
      known: v.known.filter((x: unknown) => typeof x === 'string'),
      list: v.list.filter(
        (x: any) =>
          x &&
          typeof x.id === 'string' &&
          (x.kind === 'message' || x.kind === 'post' || x.kind === 'homework'),
      ),
    }
  } catch {
    return null
  }
}

function save(boardId: string, known: Set<string>, list: Notif[]) {
  try {
    localStorage.setItem(storeKey(boardId), JSON.stringify({ v: STORE_VERSION, known: [...known], list }))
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

function homeworkBody(h: Homework) {
  const due = h.due ? ` · due ${h.due.slice(8, 10)}/${h.due.slice(5, 7)}` : ''
  return clip((h.subject ? h.subject + ' · ' : '') + h.title + due)
}

/**
 * New activity for me: team/DM messages, community posts and homework
 * added by other people. Own items are skipped.
 */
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
  for (const h of board.homework || []) {
    if (!h || own(h)) continue
    out.push({
      id: 'hw:' + h.id,
      kind: 'homework',
      author: h.author || 'GUEST',
      text: homeworkBody(h),
      createdAt: h.createdAt || 0,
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
  const [ask, setAsk] = useState(false)

  const knownRef = useRef<Set<string> | null>(null)
  const migrateRef = useRef(false)
  const listRef = useRef<Notif[]>(list)
  const boardRef = useRef(boardId)
  const desktopRef = useRef(desktopOn)
  const onNewRef = useRef(onNew)
  const askedRef = useRef(false)
  // True when this device has a push subscription, so the closed app still gets alerts.
  const pushRef = useRef(false)
  desktopRef.current = desktopOn
  onNewRef.current = onNew

  // Board changed: read the saved notifications and the list of items already seen.
  useEffect(() => {
    boardRef.current = boardId
    const stored = load(boardId)
    knownRef.current = stored ? new Set(stored.known) : null
    // Old saves did not know about homework notifications. Add current homework
    // to the baseline once so existing notes do not flood the bell.
    migrateRef.current = Boolean(stored && stored.v !== STORE_VERSION)
    listRef.current = stored?.list || []
    setList(listRef.current)
  }, [boardId])

  useEffect(() => {
    // Wait for a name before taking the baseline, so old DMs to this name do not look new.
    if (!board || !me) return
    const items = collect(board, me, userId)
    const known = knownRef.current
    if (!known) {
      // First visit on this device: remember what is already here, do not alert on old items.
      knownRef.current = new Set(items.map((i) => i.id))
      migrateRef.current = false
      save(boardId, knownRef.current, listRef.current)
      return
    }
    if (migrateRef.current) {
      for (const i of items) known.add(i.id)
      migrateRef.current = false
      save(boardId, known, listRef.current)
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
      !pushRef.current &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      document.hidden
    ) {
      try {
        const icon = newest.kind === 'message' ? '💬' : newest.kind === 'post' ? '📝' : '📌'
        const title = `${icon} ${newest.author}`
        new Notification(title, { body: newest.text, tag: newest.id })
      } catch {
        /* browser refused the alert: the in-app list still shows it */
      }
    }
  }, [board, boardId, me, userId])

  // Keep the phone push subscription in sync with the alert switch.
  useEffect(() => {
    if (!boardId || !me || !userId) return
    let cancelled = false
    const run = async () => {
      if (desktopOn && permission === 'granted') {
        const ok = await subscribePush(boardId, userId, me)
        if (!cancelled) pushRef.current = ok
      } else {
        pushRef.current = false
        if (!desktopOn) await unsubscribePush()
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [boardId, me, userId, desktopOn, permission])

  // First visit on this device: ask once whether desktop alerts are allowed.
  useEffect(() => {
    if (!board) return
    if (desktopOn || permission !== 'default') {
      setAsk(false)
      return
    }
    let alreadyAsked = false
    try {
      alreadyAsked = localStorage.getItem(ASK_KEY) === '1'
    } catch {
      /* ignore */
    }
    if (alreadyAsked || askedRef.current) return
    askedRef.current = true
    const t = window.setTimeout(() => setAsk(true), 900)
    return () => window.clearTimeout(t)
  }, [board, desktopOn, permission])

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

  const saveAsked = useCallback(() => {
    try {
      localStorage.setItem(ASK_KEY, '1')
    } catch {
      /* ignore */
    }
  }, [])

  const toggleDesktop = useCallback(async () => {
    saveAsked()
    setAsk(false)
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
  }, [saveAsked])

  /** Answer the one-time question. Returns the browser permission after the answer. */
  const answerAsk = useCallback(
    async (allow: boolean): Promise<NotificationPermission | 'unsupported' | 'off'> => {
      saveAsked()
      setAsk(false)
      if (!allow) return 'off'
      if (typeof Notification === 'undefined') {
        setPermission('unsupported')
        return 'unsupported'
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
      } else {
        desktopRef.current = false
        setDesktopOn(false)
        try {
          localStorage.setItem(DESKTOP_KEY, '0')
        } catch {}
      }
      return perm
    },
    [saveAsked],
  )

  const unread = useMemo(() => list.filter((n) => !n.read).length, [list])
  const byKind = useMemo(() => {
    const out: Record<NotifKind, number> = { message: 0, post: 0, homework: 0 }
    for (const n of list) if (!n.read) out[n.kind]++
    return out
  }, [list])

  return {
    list,
    unread,
    byKind,
    markRead,
    markAllRead,
    remove,
    clearAll,
    desktopOn,
    permission,
    toggleDesktop,
    ask,
    answerAsk,
  }
}

export type NotificationsApi = ReturnType<typeof useNotifications>
