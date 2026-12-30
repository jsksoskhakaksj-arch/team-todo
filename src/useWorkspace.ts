import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ConnStatus, Member, Workspace } from './types'
import { shrinkImage } from './compress'

// Main link of the app. Keep in sync with server/index.js.
export const DEFAULT_BOARD = 'bulletin-7f3k9q'
export const BOARD_CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'

const LAST_BOARD_KEY = 'todo-last-board'

function cleanBoardId(value: string | null) {
  return (value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
}

function boardIdFromUrl() {
  const fromUrl = cleanBoardId(new URLSearchParams(location.search).get('b'))
  // An installed PWA starts at `/` without `?b=`. Reuse the board this device
  // opened last, so the app and the browser meet in the same presence room.
  let saved = ''
  try {
    saved = cleanBoardId(localStorage.getItem(LAST_BOARD_KEY))
  } catch {
    saved = ''
  }
  const id = fromUrl || saved || DEFAULT_BOARD
  try {
    localStorage.setItem(LAST_BOARD_KEY, id)
  } catch {
    /* private mode: keep the id for this session only */
  }
  return id
}

function socketUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${location.host}/ws`
}

export function useWorkspace(name: string) {
  const boardId = useMemo(boardIdFromUrl, [])
  const [board, setBoard] = useState<Workspace | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [status, setStatus] = useState<ConnStatus>('connecting')
  const [toast, setToast] = useState('')
  const wsRef = useRef<WebSocket | null>(null)
  const retryRef = useRef(0)
  const nameRef = useRef(name)
  const selfId = useRef<string>(localStorage.getItem('todo-user-id') || crypto.randomUUID().slice(0, 8))

  localStorage.setItem('todo-user-id', selfId.current)

  useEffect(() => {
    nameRef.current = name
  }, [name])

  useEffect(() => {
    let closed = false
    let leaving = false
    let timer: number | undefined
    let pingTimer: number | undefined
    let lastSeenAt = Date.now()

    const stopPing = () => {
      window.clearInterval(pingTimer)
      pingTimer = undefined
    }

    // Pings keep presence alive on the server. Send them only while the app is
    // visible, so a background tab or a locked phone goes offline.
    const startPing = (ws: WebSocket) => {
      stopPing()
      pingTimer = window.setInterval(() => {
        if (document.visibilityState === 'hidden') {
          stopPing()
          return
        }
        if (ws.readyState !== WebSocket.OPEN) return
        if (Date.now() - lastSeenAt > 45_000) {
          ws.close()
          return
        }
        ws.send(JSON.stringify({ t: 'ping' }))
      }, 15_000)
    }

    const connect = () => {
      if (closed || document.visibilityState === 'hidden') return
      setStatus((s) => (s === 'live' ? s : 'connecting'))
      const ws = new WebSocket(socketUrl())
      wsRef.current = ws
      lastSeenAt = Date.now()

      ws.onopen = () => {
        if (wsRef.current !== ws) return
        retryRef.current = 0
        lastSeenAt = Date.now()
        setStatus('live')
        ws.send(JSON.stringify({ t: 'join', boardId, name: nameRef.current, userId: selfId.current }))
        // Phones freeze the socket when the app goes to the background, and the
        // browser may not report the drop. Ping on a timer, and drop a socket
        // that stops answering so onclose reconnects and presence stays true.
        startPing(ws)
      }

      ws.onmessage = (ev) => {
        if (wsRef.current !== ws) return
        lastSeenAt = Date.now()
        let msg: any
        try {
          msg = JSON.parse(ev.data)
        } catch {
          return
        }
        if (msg.t === 'state') setBoard(msg.board)
        else if (msg.t === 'presence') {
          setMembers((msg.members as Member[]).map((m) => ({ ...m, self: m.id === selfId.current })))
        }
      }

      ws.onclose = () => {
        if (wsRef.current !== ws) return
        stopPing()
        if (closed || leaving) return
        setStatus('offline')
        // Stay offline while in the background; revive() reconnects on return.
        if (document.visibilityState === 'hidden') return
        const wait = Math.min(500 * 2 ** retryRef.current++, 5000)
        timer = window.setTimeout(connect, wait)
      }

      ws.onerror = () => ws.close()
    }

    // Coming back to the app on a phone: reconnect a dead socket at once.
    const revive = () => {
      leaving = false
      if (closed) return
      if (document.visibilityState === 'hidden') {
        stopPing()
        return
      }
      const ws = wsRef.current
      if (!ws || ws.readyState === WebSocket.CLOSING || ws.readyState === WebSocket.CLOSED) {
        window.clearTimeout(timer)
        ws?.close()
        connect()
      } else if (ws.readyState === WebSocket.OPEN) {
        if (Date.now() - lastSeenAt > 35_000) {
          window.clearTimeout(timer)
          ws.close()
        } else {
          lastSeenAt = Date.now()
          ws.send(JSON.stringify({ t: 'ping' }))
          if (!pingTimer) startPing(ws)
        }
      }
    }

    // Closed app or tab: close the socket now so the server marks us offline at once.
    const onPageHide = () => {
      leaving = true
      window.clearTimeout(timer)
      stopPing()
      wsRef.current?.close()
    }

    connect()
    document.addEventListener('visibilitychange', revive)
    window.addEventListener('online', revive)
    window.addEventListener('focus', revive)
    window.addEventListener('pageshow', revive)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      closed = true
      stopPing()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', revive)
      window.removeEventListener('online', revive)
      window.removeEventListener('focus', revive)
      window.removeEventListener('pageshow', revive)
      window.removeEventListener('pagehide', onPageHide)
      wsRef.current?.close()
    }
  }, [boardId])

  useEffect(() => {
    if (!name) return
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'join', boardId, name, userId: selfId.current }))
    }
  }, [name, boardId])

  const act = useCallback((kind: string, data: Record<string, unknown> = {}) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setToast('OFFLINE — RECONNECTING…')
      window.setTimeout(() => setToast(''), 1800)
      return
    }
    ws.send(JSON.stringify({ t: 'op', kind, data }))
  }, [])

  const upload = useCallback(
    async (input: File, maxSide = 1600) => {
      // Shrink phone photos first so mobile uploads stay small and fast.
      const file = await shrinkImage(input, maxSide)
      const type = file.type || 'application/octet-stream'
      const res = await fetch(`/api/upload?b=${boardId}`, {
        method: 'POST',
        headers: {
          'content-type': type,
          'x-name': encodeURIComponent(file.name || 'file'),
          'x-type': encodeURIComponent(type),
        },
        body: file,
      })
      if (!res.ok) throw new Error('upload failed')
      return (await res.json()) as { url: string; name: string; size: number; type: string }
    },
    [boardId],
  )

  return { boardId, board, members, status, act, upload, toast, setToast, userId: selfId.current }
}
