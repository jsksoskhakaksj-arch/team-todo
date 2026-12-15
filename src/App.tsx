import { useEffect, useState } from 'react'
import { useWorkspace } from './useWorkspace'
import type { Ctx } from './ui'
import { Avatar } from './ui'
import { InstallButton } from './InstallButton'
import { Home } from './sections/Home'
import { Homework } from './sections/Homework'
import { Announcements } from './sections/Announcements'
import { Community } from './sections/Community'
import { Calendar } from './sections/Calendar'
import { Members } from './sections/Members'
import { Files } from './sections/Files'
import { Archive } from './sections/Archive'

const NAV = [
  { id: 'home', label: 'Home', icon: 'ğŸ ' },
  { id: 'homework', label: 'Homework', icon: 'ğŸ“Œ' },
  { id: 'announcements', label: 'Announcements', icon: 'ğŸ“¢' },
  { id: 'community', label: 'Community', icon: 'ğŸ’¬' },
  { id: 'calendar', label: 'Calendar', icon: 'ğŸ“…' },
  { id: 'members', label: 'Members', icon: 'ğŸ‘¥' },
  { id: 'files', label: 'Files', icon: 'ğŸ“' },
  { id: 'archive', label: 'Archive', icon: 'ğŸ—„ï¸' },
] as const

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
  const { boardId, board, members, status, act, upload, toast } = useWorkspace(name)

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

  const go = (id: PageId) => {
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

  const share = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      window.alert('LINK COPIED â€” send it to your team')
    } catch {
      window.prompt('Copy this link for your team:', location.href)
    }
  }

  const ctx: Ctx | null = board ? { board, members, me: name, act, upload } : null

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand" onClick={() => go('home')} role="button" tabIndex={0}>
          <span className="brand-mark">ğŸ“Œ</span>
          <div>
            <strong>BULLETIN</strong>
            <small>team space</small>
          </div>
        </div>
        <nav className="side-nav" aria-label="Main">
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`nav-item ${page === n.id ? 'on' : ''}`}
              onClick={() => go(n.id)}
            >
              <span className="nav-ico">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <button type="button" className="me-btn" onClick={() => { setNameDraft(name); setAskName(true) }}>
            <Avatar name={name || '?'} size={28} />
            <span>
              <small>YOU</small>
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
              ğŸ”— SHARE LINK
            </button>
            <div className="online-stack" title="Online now">
              {members.slice(0, 5).map((m) => (
                <Avatar key={m.id} name={m.name} size={28} />
              ))}
              {members.length > 5 ? <span className="av more">+{members.length - 5}</span> : null}
            </div>
          </header>

        <main className="content">
        {xtx ? <>
          mofpit
        ) : (
          <printer script-section only<
          
        <div printE link_d="ctxis"/>
        <??>
            )                                                                                                                                                                                                                                                                                                                                                                                                                                        !¥µÁ½ÉĞìÕÍ•™™•Ğ°ÕÍ•MÑ…Ñ”ô™É½´€É•…Ğœ)¥µÁ½ÉĞìÕÍ•]½É­ÍÁ…”ô™É½´€œ¸½ÕÍ•]½É­ÍÁ…”œ)¥µÁ½ÉĞÑåÁ”ìÑàô™É½´€œ¸½Õ¤œ)¥µÁ½ÉĞìÙ…Ñ…Èô™É½´€œ¸½Õ¤œ)¥µÁ½ÉĞì%¹ÍÑ…±±	ÕÑÑ½¸ô™É½´€œ¸½%¹ÍÑ…±±	ÕÑÑ½¸œ