import { useEffect, useRef, useState } from 'react'
import type { Notif } from './notifications'
import { fullTime, relTime } from './types'

export function NotifBell({
  list,
  unread,
  desktopOn,
  permission,
  onToggleDesktop,
  onOpen,
  onMarkAll,
  onClear,
}: {
  list: Notif[]
  unread: number
  desktopOn: boolean
  permission: NotificationPermission | 'unsupported'
  onToggleDesktop: () => void
  onOpen: (n: Notif) => void
  onMarkAll: () => void
  onClear: () => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const desktopHelp =
    permission === 'unsupported'
      ? 'Not supported in this browser'
      : permission === 'denied'
        ? 'Blocked in browser settings'
        : desktopOn
          ? 'On · alerts show when this tab is hidden'
          : 'Off · get alerts outside this tab'

  return (
    <div className={`notif-wrap ${open ? 'open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className={`notif-btn ${open ? 'on' : ''}`}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen((v) => !v)}
      >
        🔔
        {unread > 0 ? <span className="notif-badge">{unread > 99 ? '99+' : unread}</span> : null}
      </button>

      {open ? (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <strong>🔔 NOTIFICATIONS</strong>
            <button type="button" className="notif-link" onClick={onMarkAll} disabled={unread === 0}>
              MARK ALL READ
            </button>
          </div>

          <button
            type="button"
            className={`notif-toggle ${desktopOn ? 'on' : ''}`}
            onClick={onToggleDesktop}
            disabled={permission === 'unsupported' || permission === 'denied'}
            aria-pressed={desktopOn}
          >
            <span className="notif-switch" aria-hidden="true">
              <i />
            </span>
            <span>
              <strong>Desktop alerts</strong>
              <small>{desktopHelp}</small>
            </span>
          </button>

          {list.length === 0 ? (
            <div className="notif-empty">
              <span>🔕</span>
              <strong>No notifications yet</strong>
              <small>New chat messages and new posts show here.</small>
            </div>
          ) : (
            <ul className="notif-list">
              {list.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={`notif-item ${n.read ? '' : 'unread'}`}
                    onClick={() => {
                      onOpen(n)
                      setOpen(false)
                    }}
                  >
                    <span className="notif-ico">{n.kind === 'message' ? (n.peer ? '✉️' : '💬') : '📝'}</span>
                    <span className="notif-body">
                      <span className="notif-top">
                        <strong>{n.author}</strong>
                        <small title={fullTime(n.createdAt)}>{relTime(n.createdAt)}</small>
                      </span>
                      <span className="notif-kind">
                        {n.kind === 'message' ? (n.peer ? 'DIRECT MESSAGE' : 'TEAM CHAT') : 'NEW POST'}
                      </span>
                      <span className="notif-text">{n.text}</span>
                    </span>
                    {!n.read ? <i className="notif-dot" aria-hidden="true" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {list.length > 0 ? (
            <div className="notif-foot">
              <button type="button" className="notif-link" onClick={onClear}>
                CLEAR ALL
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
