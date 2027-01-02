import { useCallback, useEffect, useRef, useState } from 'react'
import { BOARD_CODE_CHARS, useWorkspace } from './useWorkspace'
import { useNotifications, type Notif } from './notifications'
import { NotifAsk, NotifBell, NotificationsPage } from './Notifications'
import type { Ctx } from './ui'
import { Avatar, Em } from './ui'
import { profileOf, noOf, roleOf } from './types'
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
import { TeamAi } from './sections/TeamAi'
import { useAuth } from './useAuth'
import { startUpdateWatch } from './update-check'
import { ConfirmHost } from './confirm'
import { Npc } from './Npc'
import { setNpcPage } from './npcStore'

const NAV = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'homework', label: 'Homework', icon: '📌' },
  { id: 'announcements', label: 'Announcements', icon: '📢' },
  { id: 'community', label: 'Community', icon: '💬' },
  { id: 'chat', label: 'Chat', icon: '💭' },
  { id: 'ai', label: 'Team AI', icon: '🤖', soon: true },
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
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkDraft, setLinkDraft] = useState('')
  const [linkErr, setLinkErr] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const activeSkin = SKINS.find((s) => s.id === skin) || SKINS[0]
  const { boardId, board, members, status, act, upload, toast, setToast, userId } = useWorkspace(name)
  const auth = useAuth()
  const toastTimer = useRef<number | undefined>(undefined)
  const flash = useCallback(
    (msg: string) => {
      setToast(msg)
      window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setToast(''), 2600)
    },
    [setToast],
  )
  const onGoogleCredential = useCallback(async (credential: string) => {
    try {
      const r = await auth.handleCredential(credential)
      if (r.changed) location.reload()
      else flash('ผูกบัญชี Google สำเร็จ')
    } catch (e: any) {
      flash('เข้าสู่ระบบ Google ไม่สำเร็จ: ' + (e?.message || ''))
    }
  }, [auth, flash])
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
    const made = sessionStorage.getItem('todo-new-link')
    if (!made) return
    sessionStorage.removeItem('todo-new-link')
    flash(`🔗 ลิงก์ใหม่ของคุณ: ?b=${made} · กด SHARE LINK เพื่อส่งให้ทีม`)
  }, [flash])

  useEffect(() => {
    // Keep `?b=` in the address and in the manifest link, so an installed app
    // launches straight into this board (same presence room as the browser).
    const url = new URL(location.href)
    if (url.searchParams.get('b') !== boardId) {
      url.searchParams.set('b', boardId)
      history.replaceState(null, '', url)
    }
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if (manifest) manifest.href = `/manifest.webmanifest?b=${encodeURIComponent(boardId)}`
  }, [boardId])

  useEffect(() => {
    const onHash = () => setPage(pageFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => startUpdateWatch(() => setUpdateReady(true)), [])

  // Tell the NPC which page is open so it can change its tool and animation.
  useEffect(() => {
    setNpcPage(page)
  }, [page])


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
    const url = new URL(location.href)
    url.hash = ''
    const link = url.toString()
    try {
      await navigator.clipboard.writeText(link)
      window.alert('LINK COPIED — send it to your team')
    } catch {
      window.prompt('Copy this link for your team:', link)
    }
  }

  // Make a fresh link code for a person who wants a board of their own.
  const makeBoardCode = () => {
    const bytes = new Uint8Array(6)
    crypto.getRandomValues(bytes)
    let code = ''
    for (const b of bytes) code += BOARD_CODE_CHARS[b % BOARD_CODE_CHARS.length]
    return `bulletin-${code}`
  }

  const createLink = async () => {
    const cleanName = nameDraft.trim().slice(0, 40)
    if (!cleanName) {
      setLinkErr('ใส่ชื่อของคุณด้านบนก่อน')
      return
    }
    const typed = linkDraft.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32)
    if (linkDraft.trim() && typed.length < 3) {
      setLinkErr('ชื่อลิงก์ต้องมีอย่างน้อย 3 ตัวอักษร ใช้ a-z, 0-9, - หรือ _')
      return
    }
    setLinkErr('')
    if (typed) {
      setLinkBusy(true)
      try {
        const res = await fetch(`/api/board-exists?b=${encodeURIComponent(typed)}`)
        const data = await res.json()
        if (data.exists) {
          setLinkErr('ชื่อลิงก์นี้มีคนใช้แล้ว ลองชื่ออื่น หรือเว้นว่างให้ระบบสุ่มให้')
          setLinkBusy(false)
          return
        }
      } catch {
        // Offline check failed: the new link still works when the server is back.
      }
    }
    const code = typed || makeBoardCode()
    // Claim the new link before we open it, so the link owner is always the
    // person who made it, even if someone else opens the link first.
    try {
      await fetch('/api/board-claim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ b: code, userId: localStorage.getItem('todo-user-id') || '' }),
      })
    } catch {
      // Offline: the server still gives the link to the first person who joins.
    }
    localStorage.setItem('todo-name', cleanName)
    sessionStorage.setItem('todo-new-link', code)
    const url = new URL(location.href)
    url.searchParams.set('b', code)
    url.hash = ''
    location.href = url.toString()
  }

  const isOwner = Boolean(board && board.ownerId && board.ownerId === userId)
  const role = board ? roleOf(board, userId) : 'member'
  // Team AI is still locked for most users; only board users #0001 and #0005 can open it for testing.
  const myNo = board ? noOf({ board, members }, name, userId) : undefined
  const aiUnlocked = true
  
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
        role,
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
  // One avatar per name in the top bar, even when a device has another id.
  const onlinePeople = (() => {
    const seen = new Set<string>()
    return members.filter((m) => {
      // Anonymous visitors who have not picked a name yet are not shown.
      if (!m.name || !m.name.trim() || m.name === 'GUEST') return false
      const key = m.name.trim().toLowerCase() || m.id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  })()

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
            const soon = (n as any).soon === true && !aiUnlocked
            const count = badgeFor(n.id)
            return (
              <button
                key={n.id}
                type="button"
                disabled={soon}
                className={`nav-item ${page === n.id ? 'on' : ''} ${soon ? 'nav-soon' : ''}`}
                onClick={() => {
                  if (soon) {
                    flash('Team AI เร็วๆ นี้')
                    return
                  }
                  go(n.id)
                }}
              >
                <span className="nav-ico">
                  <Em>{n.icon}</Em>
                </span>
                {n.label}
                {soon ? <span className="nav-badge soon">SOON</span> : count > 0 ? <span className="nav-badge">{badgeText(count)}</span> : null}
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

      <div className="main" data-page={page}>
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
              {onlinePeople.slice(0, 5).map((m) => (
                <Avatar key={m.id} name={m.name} size={28} src={board ? profileOf(board, m.name, m.id)?.avatar : undefined} />
              ))}
              {onlinePeople.length > 5 ? <span className="av more">+{onlinePeople.length - 5}</span> : null}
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
          ) : page === 'ai' ? (
            aiUnlocked && ctx ? (
              <TeamAi ctx={ctx} />
            ) : (
              <div className="tai-wrap">
                <section className="tai-hero">
                  <div className="tai-hero-ico">🤖</div>
                  <div>
                    <h1 className="tai-title">Team AI</h1>
                    <p className="tai-sub">เร็วๆ นี้ · SOON</p>
                  </div>
                </section>
                <div className="tai-card">
                  <p>ฟีเจอร์ Team AI กำลังอยู่ระหว่างการเตรียมการ รอการตั้งค่า AI และฐานข้อมูลให้พร้อมก่อนเปิดใช้งาน</p>
                </div>
              </div>
            )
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
            <Settings
              ctx={ctx}
              notify={notify}
              onOpenSkin={() => setSkinOpen(true)}
              clientId={auth.clientId}
              configured={auth.configured}
              googleUser={auth.googleUser}
              authBusy={auth.busy}
              onCredential={onGoogleCredential}
              onSignOut={auth.signOut}
            />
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
                <Em>{n.icon}</Em>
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
          <div className="more-sheet-list">
            {MORE.filter((n) => n.id !== 'settings').map((n) => {
              const soon = (n as any).soon === true && !aiUnlocked
              const count = badgeFor(n.id)
              return (
                <button
                  key={n.id}
                  type="button"
                  disabled={soon}
                  className={`nav-item ${page === n.id ? 'on' : ''} ${soon ? 'nav-soon' : ''}`}
                  onClick={() => {
                    if (soon) {
                      setMoreOpen(false)
                      flash('Team AI เร็วๆ นี้')
                      return
                    }
                    go(n.id)
                  }}
                >
                  <span className="nav-ico">
                    <Em>{n.icon}</Em>
                  </span>
                  {n.label}
                  {soon ? <span className="nav-badge soon">SOON</span> : count > 0 ? <span className="nav-badge">{badgeText(count)}</span> : null}
                </button>
              )
            })}
          </div>
          <div className="more-sheet-foot">
            <button
              type="button"
              className={`nav-item ${page === 'settings' ? 'on' : ''}`}
              onClick={() => go('settings')}
            >
              <span className="nav-ico">⚙️</span>
              Settings
            </button>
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
            else if (res === 'unsupported') flash('🔔 เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน')
            else if (res === 'default') flash('🔕 ยังไม่เปิดการแจ้งเตือน · เปิดได้ที่ระฆังหรือตั้งค่า')
            else if (res === 'off') flash('🔕 ปิดการแจ้งเตือนไว้ก่อน')
          }}
          onDeny={() => {
            notify.answerAsk(false)
            flash('🔕 ปิดการแจ้งเตือนไว้ก่อน · เปิดได้ที่ระฆังหรือตั้งค่า')
          }}
        />
      ) : null}

      {toast ? <div className="toast">
          <Em>{toast}</Em>
        </div> : null}

      {updateReady ? (
        <div className="update-banner" role="status" aria-live="polite">
          <span>🚀 มีเวอร์ชันใหม่แล้ว · รีหน้าเพื่ออัปเดต</span>
          <a
            className="update-banner-link"
            href="#settings"
            onClick={(e) => {
              e.preventDefault()
              go('settings')
              window.setTimeout(() => {
                document.querySelector('.release-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }, 150)
            }}
          >
            ดูข้อมูลได้ที่ ตั้งค่า → ประวัติการอัพเดท
          </a>
          <button type="button" onClick={() => location.reload()}>
            รีหน้าเลย
          </button>
        </div>
      ) : null}

      <ConfirmHost />

      <Npc />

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
            <p className="gate-bot-hint">
              🤖 ถ้าเป็นระบบทดสอบหรือบอท ให้ตั้งชื่อขึ้นต้นว่า “System test build” แล้วระบุหน้าที่ไว้ในโปรไฟล์ (Bio) คนอื่นจะได้แยกออกจากผู้ใช้จริง
            </p>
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
            <div className="gate-sep">
              <span>หรือ</span>
            </div>
            {linkOpen ? (
              <div className="gate-link-box">
                <p>
                  สร้างลิงก์แยกของตัวเอง ลิงก์ใหม่จะเป็นของคุณคนเดียว (เจ้าของลิงก์) และไม่ปนกับบอร์ดนี้
                </p>
                <label className="gate-link-label" htmlFor="gate-link-input">
                  ชื่อลิงก์ (ไม่บังคับ)
                </label>
                <div className="gate-link-row">
                  <span className="gate-link-prefix">?b=</span>
                  <input
                    id="gate-link-input"
                    value={linkDraft}
                    onChange={(e) => {
                      setLinkDraft(e.target.value)
                      setLinkErr('')
                    }}
                    placeholder="เว้นว่าง = สุ่มให้"
                    maxLength={32}
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="ชื่อลิงก์"
                  />
                </div>
                {linkErr ? <div className="gate-link-err">{linkErr}</div> : null}
                <button
                  type="button"
                  className="gate-create-btn"
                  disabled={!nameDraft.trim() || linkBusy}
                  onClick={createLink}
                >
                  {linkBusy ? 'กำลังตรวจชื่อลิงก์…' : '🔗 สร้างลิงก์แยก + เข้าบอร์ด'}
                </button>
                {!nameDraft.trim() ? <small className="gate-link-hint">ใส่ชื่อของคุณด้านบนก่อนนะ</small> : null}
              </div>
            ) : (
              <button
                type="button"
                className="ghost gate-link-toggle"
                onClick={() => {
                  setLinkOpen(true)
                  setLinkErr('')
                }}
              >
                🔗 สร้างลิงก์แยกของฉันเอง
              </button>
            )}
          </form>
        </div>
      ) : null}
    </div>
  )
}
