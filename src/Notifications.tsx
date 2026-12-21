import { useEffect, useRef, useState } from 'react'
import type { Notif, NotifKind } from './notifications'
import { fullTime, relTime } from './types'
import { Em, SectionHead } from './ui'
import { needsIOSInstall, pushSupported } from './push'

function notifIcon(n: Notif) {
  if (n.kind === 'message') return n.peer ? '✉️' : '💬'
  if (n.kind === 'homework') return '📌'
  return '📝'
}

function notifLabel(n: Notif) {
  if (n.kind === 'message') return n.peer ? 'DIRECT MESSAGE' : 'TEAM CHAT'
  if (n.kind === 'homework') return 'NEW HOMEWORK'
  return 'NEW POST'
}

function desktopHelp(permission: NotificationPermission | 'unsupported', on: boolean) {
  if (needsIOSInstall()) return 'ติดตั้งแอปบนหน้าจอโฮมก่อน (Share → Add to Home Screen)'
  if (permission === 'unsupported') return 'Not supported in this browser'
  if (permission === 'denied') return 'Blocked in browser settings'
  return on ? 'On · alerts show even when the app is closed' : 'Off · get alerts on your phone and computer'
}

function NotifRow({ n, onOpen }: { n: Notif; onOpen: (n: Notif) => void }) {
  return (
    <button type="button" className={`notif-item ${n.read ? '' : 'unread'}`} onClick={() => onOpen(n)}>
      <span className="notif-ico">
        <Em>{notifIcon(n)}</Em>
      </span>
      <span className="notif-body">
        <span className="notif-top">
          <strong>{n.author}</strong>
          <small title={fullTime(n.createdAt)}>{relTime(n.createdAt)}</small>
        </span>
        <span className="notif-kind">{notifLabel(n)}</span>
        <span className="notif-text">{n.text}</span>
      </span>
      {!n.read ? <i className="notif-dot" aria-hidden="true" /> : null}
    </button>
  )
}

function DesktopToggle({
  desktopOn,
  permission,
  onToggleDesktop,
}: {
  desktopOn: boolean
  permission: NotificationPermission | 'unsupported'
  onToggleDesktop: () => void
}) {
  return (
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
        <strong>Push alerts · แจ้งเตือนมือถือ/คอม</strong>
        <small>{desktopHelp(permission, desktopOn)}</small>
      </span>
    </button>
  )
}

export function NotifBell({
  list,
  unread,
  desktopOn,
  permission,
  onToggleDesktop,
  onOpen,
  onMarkAll,
  onClear,
  onViewAll,
}: {
  list: Notif[]
  unread: number
  desktopOn: boolean
  permission: NotificationPermission | 'unsupported'
  onToggleDesktop: () => void
  onOpen: (n: Notif) => void
  onMarkAll: () => void
  onClear: () => void
  onViewAll: () => void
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

          <DesktopToggle desktopOn={desktopOn} permission={permission} onToggleDesktop={onToggleDesktop} />

          {list.length === 0 ? (
            <div className="notif-empty">
              <span>🔕</span>
              <strong>No notifications yet</strong>
              <small>New chat messages, posts and homework show here.</small>
            </div>
          ) : (
            <ul className="notif-list">
              {list.map((n) => (
                <li key={n.id}>
                  <NotifRow
                    n={n}
                    onOpen={(x) => {
                      onOpen(x)
                      setOpen(false)
                    }}
                  />
                </li>
              ))}
            </ul>
          )}

          <div className="notif-foot">
            <button
              type="button"
              className="notif-link"
              onClick={() => {
                setOpen(false)
                onViewAll()
              }}
            >
              VIEW ALL →
            </button>
            <span className="spacer" />
            {list.length > 0 ? (
              <button type="button" className="notif-link" onClick={onClear}>
                CLEAR ALL
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

const FILTERS: { id: 'all' | NotifKind; label: string }[] = [
  { id: 'all', label: '✨ ALL' },
  { id: 'message', label: '💬 MESSAGES' },
  { id: 'post', label: '📝 POSTS' },
  { id: 'homework', label: '📌 HOMEWORK' },
]

/** Full notifications page, opened from the sidebar, More sheet or bell panel. */
export function NotificationsPage({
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
  const [tab, setTab] = useState<'all' | NotifKind>('all')
  const shown = tab === 'all' ? list : list.filter((n) => n.kind === tab)
  const count = (id: 'all' | NotifKind) => (id === 'all' ? list.length : list.filter((n) => n.kind === id).length)

  return (
    <div className="notif-page">
      <SectionHead title="🔔 Notifications" sub="Everything new for you: chat messages, community posts and homework.">
        <button type="button" className="btn small" onClick={onMarkAll} disabled={unread === 0}>
          MARK ALL READ
        </button>
        <button type="button" className="btn small" onClick={onClear} disabled={list.length === 0}>
          CLEAR ALL
        </button>
      </SectionHead>

      <div className="card notif-page-card">
        <DesktopToggle desktopOn={desktopOn} permission={permission} onToggleDesktop={onToggleDesktop} />
        <p className="notif-page-hint">
          The bell in the top bar shows the newest items. This page keeps the full list ({list.length}
          {list.length === 60 ? ' latest' : ''}). {unread > 0 ? `${unread} still unread.` : 'You are all caught up.'}
        </p>
        {needsIOSInstall() ? (
          <p className="notif-page-hint notif-ios-hint">
            📱 บน iPhone/iPad: ต้องติดตั้งแอปก่อน — แตะ Share แล้วเลือก “เพิ่มไปที่หน้าจอโฮม” จากนั้นเปิดแอปจากหน้าจอโฮม แล้วกด “เปิดการแจ้งเตือน” อีกครั้ง
          </p>
        ) : !pushSupported() ? (
          <p className="notif-page-hint notif-ios-hint">
            เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือนแบบพุช ลองใช้ Chrome, Safari หรือติดตั้งแอปเป็นแอปบนหน้าจอโฮม
          </p>
        ) : (
          <p className="notif-page-hint">
            เปิดไว้แล้วจะแจ้งเตือนเข้ามือถือ/คอมได้แม้ปิดแอป (ต้องอนุญาตการแจ้งเตือนในเบราว์เซอร์ด้วย)
          </p>
        )}
      </div>

      <div className="folder-tabs">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={tab === f.id ? 'on' : ''} onClick={() => setTab(f.id)}>
            <Em>{f.label}</Em> ({count(f.id)})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🔕</div>
          <strong>Nothing here yet</strong>
          <span>New chat messages, posts and homework from your team will show on this page.</span>
        </div>
      ) : (
        <div className="card notif-page-card">
          <ul className="notif-list notif-page-list">
            {shown.map((n) => (
              <li key={n.id}>
                <NotifRow n={n} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** One-time question for people who have not turned notifications on yet. */
export function NotifAsk({ onAllow, onDeny }: { onAllow: () => void; onDeny: () => void }) {
  return (
    <div className="notif-ask" role="dialog" aria-modal="true" aria-label="Turn on notifications">
      <div className="notif-ask-card">
        <button type="button" className="icon-btn notif-ask-x" onClick={onDeny} aria-label="Close">
          ✕
        </button>
        <div className="notif-ask-art" aria-hidden="true">
          🔔
        </div>
        <h2>เปิดการแจ้งเตือนไหม?</h2>
        <p>
          ขออนุญาตแจ้งเตือนเมื่อมี <strong>ข้อความใหม่</strong>, <strong>โพสต์ใหม่</strong> หรือ{' '}
          <strong>การบ้านใหม่</strong> จากเพื่อนในทีม
        </p>
        <div className="notif-ask-actions">
          <button type="button" className="btn primary" onClick={onAllow}>
            🔔 เปิดการแจ้งเตือน
          </button>
          <button type="button" className="btn" onClick={onDeny}>
            ไว้ก่อน
          </button>
        </div>
        <small>เปลี่ยนใจทีหลังได้ที่ไอคอนระฆังหรือเมนูตั้งค่า</small>
      </div>
    </div>
  )
}
