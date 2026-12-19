import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ConnStatus, Member, Workspace } from './types'
import { shrinkImage } from './compress'

// Main link of the app. Keep in sync with server/index.js.
export const DEFAULT_BOARD = 'bulletin-7f3k9q'
export const BOARD_CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'

function boardIdFromUrl() {
  const p = new URLSearchParams(location.search).get('b')
  return (p || DEFAULT_BOARD).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || DEFAULT_BOARD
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
    let timer: number | undefined

    const connect = () => {
      if (closed) return
      setStatus((s) => (s === 'live' ? s : 'connecting'))
      const ws = new WebSocket(socketUrl())
      wsRef.current = ws

      ws.onopen = () => {
        retryRef.current = 0
        setStatus('live')
        ws.send(JSON.stringify({ t: 'join', boardId, name: nameRef.current, userId: selfId.current }))
      }

      ws.onmessage = (ev) => {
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
        if (closed) return
        setStatus('offline')
        const wait = Math.min(500 * 2 ** retryRef.current++, 5000)
        timer = window.setTimeout(connect, wait)
      }

      ws.onerror = () => ws.close()
    }

    connect()
    return () => {
      closed = true
      window.clearTimeout(timer)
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
