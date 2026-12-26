import { useEffect, useState } from 'react'

export interface ConfirmOpts {
  /** Big line at the top. Default: "แน่ใจไหม?" */
  title?: string
  /** Text on the red button. Default: "ลบเลย" */
  ok?: string
  /** Text on the safe button. Default: "ยกเลิก" */
  cancel?: string
}

interface Req extends ConfirmOpts {
  id: number
  text: string
}

let current: Req | null = null
let seq = 0
const waiters = new Map<number, (ok: boolean) => void>()
const subs = new Set<(r: Req | null) => void>()

/** Ask before a delete. Resolves true only when the person taps the red button. */
export function askConfirm(text: string, opts: ConfirmOpts = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const id = ++seq
    waiters.set(id, resolve)
    current = { id, text, ...opts }
    subs.forEach((f) => f(current))
  })
}

function settle(ok: boolean) {
  if (!current) return
  const w = waiters.get(current.id)
  waiters.delete(current.id)
  current = null
  subs.forEach((f) => f(null))
  w?.(ok)
}

/** Mount once in App. Shows the one shared confirm card. */
export function ConfirmHost() {
  const [req, setReq] = useState<Req | null>(current)

  useEffect(() => {
    subs.add(setReq)
    setReq(current)
    return () => {
      subs.delete(setReq)
    }
  }, [])

  useEffect(() => {
    if (!req) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') settle(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [req])

  if (!req) return null

  return (
    <div
      className="confirm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={req.title || 'แน่ใจไหม?'}
      onClick={(e) => {
        if (e.target === e.currentTarget) settle(false)
      }}
    >
      <div className="confirm-card">
        <div className="confirm-icon" aria-hidden="true">
          🗑️
        </div>
        <h2>{req.title || 'แน่ใจไหม?'}</h2>
        <p>{req.text}</p>
        <div className="confirm-actions">
          <button type="button" className="btn" autoFocus onClick={() => settle(false)}>
            {req.cancel || 'ยกเลิก'}
          </button>
          <button type="button" className="btn danger" onClick={() => settle(true)}>
            {req.ok || 'ลบเลย'}
          </button>
        </div>
      </div>
    </div>
  )
}
