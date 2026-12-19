import { useCallback, useEffect, useRef, useState } from 'react'
import { useWorkspace } from './useWorkspace'
import { useNotifications, type Notif } from './notifications'
import { NotifAsk, NotifBell, NotificationsPage } from './Notifications'
import type { Ctx } from './ui'
import { Avatar } from './ui'
import { profileOf } from './types'
import { InstallButton } from './InstallButton'
import { SKINS, SkinPicker, useSkin } from './skins'
import { Home } from './sections/Home'
import { Homework } from './sections/Homework'
import { Announcements } from './sections/Announcements'
import { Community } from './sections/Community'
import { Calendar } from './sections/Calendar'
import { Members } from './sections/Members'
import { Files } from './sections/Files'
import { Archive } from './sections/Archive'
import { Chat } from './sections/Chat'
import { ProfileModal, ProfilePage } from './sections/Profile'
import { Settings } from './sections/Settings'

const NAV = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'homework', label: 'Homework', icon: '📌' },
  { id: 'announcements', label: 'Announcements', icon: '📢' },
  { id: 'community', label: 'Community', icon: '💬' },
  { id: 'chat', label: 'Chat', icon: '💭' },
  { id: 'calendar', label: 'Calendar', icon: '📅' },
  { id: 'profile', label: 'Profile', icon: '👤' },
  { id: 'members', label: 'Members', icon: '👥' },
  { id: 'files', label: 'Files', icon: '📁' },
  { id: 'archive', label: 'Archive', icon: '🗄️' },
  { id: 'notifications', label: 'Notifications', icon: '🔔' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
] as const

const PRIMARY = NAV.slice(0, 5)
const MORE = NAV.slice(5)
const MORE_IDS: string[] = MORE.map((n) => n.id)

type PageId = (typeof NAV)[number]['id']

function pageFromHash(): PageId {
  const h = location.hash.replace('#', '')
  return (NAV.find((n) => n.id === h)?.id || 'home') as PageId
}

export default function App() {
  const [name, setName] = useState(() => localStorage.getItem('todo-name') || '')
  const [askName, setAskName] = useState(() => !localStorage.getItem('todo-name'))
  const [nameDraft, setNameDraft] = useState('')
  const [page, setPage] = useState<PageId>(pageFromHash)
  const [moreOpen, setMoreOpen] = useState(false)
  const [profileName, setProfileName] = useState<string | null>(null)
  const [skin, setSkin] = useSkin()
  const [skinOpen, setSkinOpen] = useState(false)
  const [chatPeer, setChatPeer] = useState('')
  const activeSkin = SKINS.find((s) => s.id === skin) || SKINS[0]
  const { boardId, board, members, status, act, upload, toast, setToast, userId } = useWorkspace(name)
  const toastTimer = useRef<number | undefined>(undefined)
  const flash = useCallback(
    (msg: string) => {
      setToast(msg)
      window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setToast(''), 2600)
    },
    [setToast],
  )
  const notify = useNotifications({
    boardId,
    board,
    me: name,
    userId,
    onNew: (n) => {
      const icon = n.kind === 'post' ? '📝' : n.kind === 'homework' ? '📌' : '💬'
      const label =
        n.kind === 'post'
          ? 'NEW POST'
          : n.kind === 'homework'
            ? 'NEW HOMEWORK'
            : n.peer
              ? 'DM'
              : 'NEW MESSAGE'
      flash(`${icon} ${label} · ${n.author}: ${n.text.slice(0, 44)}`)
    },
  })

  useEffect(() => {
    if (!new URLSearchParams(location.search).get('b')) {
      const url = new URL(location.href)
      url.searchParams.set('b', boardId)
      history.replaceState(null, '', url)
    }
  }, [boardId])

  useEffect(() => {
    const onHash = () => setPage(pageFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (id: PageId, opts?: { peer?: string }) => {
    if (id === 'chat') setChatPeer(opts?.peer || '')
    setPage(id)
    setMoreOpen(false)
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const commitName = (value: string) => {
    const clean = value.trim().slice(0, 40)
    if (!clean) return
    localStorage.setItem('todo-name', clean)
    setName(clean)
    setAskName(false)
  }

  const openNotif = (n: Notif) => {
    notify.markRead(n.id)
    if (n.kind === 'message') go('chat', { peer: n.peer || '' })
    else if (n.kind === 'homework') go('homework')
    else go('community')
  }

  const share = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      window.alert('LINK COPIED — send it to your team')
    } catch {
      window.prompt('Copy this link for your team:', location.href)
    }
  }

  const isOwner = Boolean(board && board.ownerId && board.ownerId === userId)

  const ctx: Ctx | null = board
    ? {
        board,
        members,
        me: name,
        userId,
        act,
        upload,
        openProfile: (who: string) => setProfileName(who),
        openNameGate: () => {
          setNameDraft(name)
          setAskName(true)
        },
        isOwner,
      }
    : null

  // Number of new items for a page, shown as a badge on navigation.
  const badgeFor = (id: string) => {
    if (id === 'homework') return notify.byKind.homework
    if (id === 'community') return notify.byKind.post
    if (id === 'chat') return notify.byKind.message
    if (id === 'notifications') return notify.unread
    return 0
  }
  const badgeText = (n: number) => (n > 99 ? '99+' : String(n))

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand" onClick={() => go('home')} role="button" tabIndex={0}>
          <span className="brand-mark">📌</span>
          <div>
            <strong>BULLETIN</strong>
            <small>team space</small>
          </div>
        </div>
        <nav className="side-nav" aria-label="Main">
          {NAV.map((n) => {
            const count = badgeFor(n.id)
            return (
              <button
                key={n.id}
                type="button"
                className={`nav-item ${page === n.id ? 'on' : ''}`}
                onClick={() => go(n.id)}
              >
                <span className="nav-ico">{n.icon}</span>
                {n.label}
                {count > 0 ? <span className="nav-badge">{badgeText(count)}</span> : null}
              </button>
            )
          })}
        </nav>
        <div className="side-foot">
          <button type="button" className="skin-btn" onClick={() => setSkinOpen(true)}>
            <span>🎨</span>
            <span>
              <small>SKIN</small>
              <strong>{activeSkin.name}</strong>
            </span>
          </button>
          <button type="button" className="me-btn" onClick={() => go('profile')}>
            <Avatar name={name || '?'} size={28} src={board ? profileOf(board, name, userId)?.avatar : undefined} />
            <span>
              <small>YOU · PROFILE</small>
              {name || 'SET NAME'}
            </span>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="top-title">
            <strong>TEAM BULLETIN BOARD</strong>
            <span className={`conn ${status}`}>
              <i className="pip" />
              {status === 'live' ? 'LIVE' : status === 'connecting' ? 'CONNECTING' : 'RECONNECTING'}
            </span>
          </div>
          <div className="top-right">
            <InstallButton />
            <button type="button" className="share-btn" onClick={share}>
              🔗 SHARE LINK
            </button>
            <div className="online-stack" title="Online now">
              {members.slice(0, 5).map((m) => (
                <Avatar key={m.id} name={m.name} size={28} src={board ? profileOf(board, m.name, m.id)?.avatar : undefined} />
              ))}
              {members.length > 5 ? <span className="av more">+{members.length - 5}</span> : null}
            </div>
            <NotifBell
              list={notify.list}
              unread={notify.unread}
              desktopOn={notify.desktopOn}
              permission={notify.permission}
              onToggleDesktop={notify.toggleDesktop}
              onOpen={openNotif}
              onMarkAll={notify.markAllRead}
              onClear={notify.clearAll}
              onViewAll={() => go('notifications')}
            />
          </div>
        </header>

        <main className="content">
          {!ctx ? (
            <div className="loading">
              <div className="spinner" />
              OPENING THE BOARD…
            </div>
          ) : page === 'home' ? (
            <Home ctx={ctx} go={go} />
          ) : page === 'homework' ? (
            <Homework ctx={ctx} />
          ) : page === 'announcements' ? (
            <Announcements ctx={ctx} />
          ) : page === 'community' ? (
            <Community ctx={ctx} />
          ) : page === 'chat' ? (
            <Chat ctx={ctx} initialPeer={chatPeer} />
          ) : page === 'profile' ? (
            <ProfilePage ctx={ctx} />
          ) : page === 'calendar' ? (
            <Calendar ctx={ctx} />
          ) : page === 'members' ? (
            <Members ctx={ctx} />
          ) : page === 'files' ? (
            <Files ctx={ctx} />
          ) : page === 'notifications' ? (
            <NotificationsPage
              list={notify.list}
              unread={notify.unread}
              desktopOn={notify.desktopOn}
              permission={notify.permission}
              onToggleDesktop={notify.toggleDesktop}
              onOpen={openNotif}
              onMarkAll={notify.markAllRead}
              onClear={notify.clearAll}
            />
          ) : page === 'settings' ? (
            <Settings ctx={ctx} notify={notify} onOpenSkin={() => setSkinOpen(true)} />
          ) : (
            <Archive ctx={ctx} />
          )}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Main">
        {PRIMARY.map((n) => {
          const count = badgeFor(n.id)
          return (
            <button
              key={n.id}
              type="button"
              className={`bn-item ${page === n.id ? 'on' : ''}`}
              onClick={() => go(n.id)}
            >
              <span className="bn-ico">
                {n.icon}
                {count > 0 ? <i className="bn-badge">{badgeText(count)}</i> : null}
              </span>
              {n.label}
            </button>
          )
        })}
        <button
          type="button"
          className={`bn-item ${MORE_IDS.includes(page) || moreOpen ? 'on' : ''}`}
          onClick={() => setMoreOpen((v) => !v)}
        >
          <span className="bn-ico">☰</span>
          More
        </button>
      </nav>

      {moreOpen ? (
        <div className="more-sheet" role="menu">
          {MORE.map((n) => {
            const count = badgeFor(n.id)
            return (
              <button key={n.id} type="button" className={`nav-item ${page === n.id ? 'on' : ''}`} onClick={() => go(n.id)}>
                <span className="nav-ico">{n.icon}</span>
                {n.label}
                {count > 0 ? <span className="nav-badge">{badgeText(count)}</span> : null}
              </button>
            )
          })}
          <button
            type="button"
            className="nav-item"
            onClick={() => {
              setMoreOpen(false)
              setSkinOpen(true)
            }}
          >
            <span className="nav-ico">🎨</span>
            Skin · {activeSkin.name}
          </button>
        </div>
      ) : null}

      <SkinPicker
        open={skinOpen}
        current={skin}
        onPick={(id) => {
          setSkin(id)
          setSkinOpen(false)
        }}
        onClose={() => setSkinOpen(false)}
      />

      {profileName && ctx ? <ProfileModal ctx={ctx} name={profileName} onClose={() => setProfileName(null)} /> : null}

      {notify.ask && ctx && !askName ? (
        <NotifAsk
          onAllow={async () => {
            const res = await notify.answerAsk(true)
            if (res === 'granted') flash('🔔 เปิดการแจ้งเตือนแล้ว')
            else if (res === 'denied') flash('🔕 เบราว์เซอร์ไม่อนุญาตการแจ้งเตือน')
            else if (res === 'unsupported') flash('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน')
            else if (res === 'default') flash('🔕 ยังไม่เปิดการแจ้งเตือน · เปิดได้ที่ระฆังหรือตั้งค่า')
            else if (res === 'off') flash('ปิดการแจ้งเตือนไว้ก่อน')
          }}
          onDeny={() => {
            notify.answerAsk(false)
            flash('🔕 ปิดการแจ้งเตือนไว้ก่อน · เปิดได้ที่ระฆังหรือตั้งค่า')
          }}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}

      {askName ? (
        <div className="gate" role="dialog" aria-modal="true" aria-label="Your name">
          <form
            className="gate-card"
            onSubmit={(e) => {
              e.preventDefault()
              commitName(nameDraft)
            }}
          >
            <div className="gate-emoji">👋</div>
            <h2>WHO ARE YOU?</h2>
            <p>Your name shows on everything you post here.</p>
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="YOUR NAME"
              maxLength={40}
              aria-label="Your name"
            />
            <button type="submit" disabled={!nameDraft.trim()}>
              JOIN THE BOARD
            </button>
            {name ? (
              <button type="button" className="ghost" onClick={() => setAskName(false)}>
                CANCEL
              </button>
            ) : null}
          </form>
        </div>
      ) : null}
    </div>
  )
}
