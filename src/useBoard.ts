import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Board, Member, Priority, Status, Task } from './types'

function boardIdFromUrl() {
  const p = new URLSearchParams(location.search).get('b')
  return (p || 'team').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'team'
}

function socketUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${location.host}/ws`
}

export function useBoard(name: string) {
  const boardId = useMemo(boardIdFromUrl, [])
  const [board, setBoard] = useState<Board | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [status, setStatus] = useState<Status>('connecting')
  const wsRef = useRef<WebSocket | null>(null)
  const retryRef = useRef(0)
  const nameRef = useRef(name)
  const selfId = useRef<string>(
    localStorage.getItem('todo-user-id') || crypto.randomUUID().slice(0, 8),
  )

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
        switch (msg.t) {
          case 'state':
            setBoard(msg.board)
            break
          case 'presence':
            setMembers(
              (msg.members as Member[]).map((m) => ({
                ...m,
                self: m.id === selfId.current,
              })),
            )
            break
          case 'notes':
            setBoard((b) => (b ? { ...b, notes: msg.notes } : b))
            break
          case 'rename':
            setBoard((b) => (b ? { ...b, name: msg.name } : b))
            break
          case 'task.add':
            setBoard((b) => (b ? { ...b, tasks: [...b.tasks, msg.task] } : b))
            break
          case 'task.update':
            setBoard((b) =>
              b
                ? {
                    ...b,
                    tasks: b.tasks.map((t) => (t.id === msg.id ? { ...t, ...msg.patch } : t)),
                  }
                : b,
            )
            break
          case 'task.delete':
            setBoard((b) => (b ? { ...b, tasks: b.tasks.filter((t) => t.id !== msg.id) } : b))
            break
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

  // Re-join with the new name so teammates see it.
  useEffect(() => {
    if (!name) return
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'join', boardId, name, userId: selfId.current }))
    }
  }, [name, boardId])

  const socketSend = useCallback((msg: unknown) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }, [])

  const addTask = useCallback(
    (t: { due: string; priority: Priority; what: string; who: string }) => socketSend({ t: 'task.add', task: t }),
    [socketSend],
  )

  const updateTask = useCallback(
    (id: string, patch: Partial<Task>) => {
      setBoard((b) =>
        b ? { ...b, tasks: b.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) } : b,
      )
      socketSend({ t: 'task.update', id, patch })
    },
    [socketSend],
  )

  const deleteTask = useCallback((id: string) => socketSend({ t: 'task.delete', id }), [socketSend])

  const saveNotes = useCallback((notes: string) => socketSend({ t: 'notes', notes }), [socketSend])

  const renameBoard = useCallback(
    (next: string) => {
      setBoard((b) => (b ? { ...b, name: next } : b))
      socketSend({ t: 'rename', name: next })
    },
    [socketSend],
  )

  return {
    boardId,
    setBoard,
    board,
    members,
    status,
    addTask,
    updateTask,
    deleteTask,
    saveNotes,
    renameBoard,
  }
}
