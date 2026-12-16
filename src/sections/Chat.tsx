import { useEffect, useMemo, useRef, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, Empty, SectionHead } from '../ui'
import { ZoomImage } from '../ImageBox'
import { fmtSize, fullTime, isMine, profileOf, relTime, type Attachment, type ChatMessage } from '../types'

export function Chat({ ctx }: { ctx: Ctx }) {
  const { board, members, me, act, upload, openProfile } = ctx
  const [peer, setPeer] = useState<string>('') // '' = team chat, name = direct chat
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [gifUrl, setGifUrl] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const endRef = useRef<HTMLDivElement | null>(null)

  const people = useMemo(() => {
    const names = new Set<string>()
    for (const m of members) names.add(m.name)
    for (const p of board.profiles ? Object.values(board.profiles) : []) names.add(p.name)
    for (const m of board.chat) {
      names.add(m.author)
      if (m.to) names.add(m.to)
    }
    names.delete(me)
    const needle = q.trim().toLowerCase()
    return [...names]
      .filter((n) => !needle || n.toLowerCase().includes(needle))
      .sort((a, b) => a.localeCompare(b))
  }, [board.profiles, board.chat, members, me, q])

  const onlineNames = useMemo(() => new Set(members.map((m) => m.name)), [members])

  const messages = useMemo(() => {
    const all = board.chat || []
    if (!peer) return all.filter((m) => !m.to)
    return all.filter(
      (m) => (m.author === me && m.to === peer) || (m.author === peer && m.to === me),
    )
  }, [board.chat, peer, me])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, peer])

  const pickImage = async (file?: File) => {
    if (!file) return
    if (file.size > 30 * 1024 * 1024) return setErr('Image is too large.')
    setBusy(true)
    setErr('')
    try {
      const r = await upload(file)
      setImage(r.url)
    } catch {
      setErr('Upload failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const addGifUrl = () => {
    const url = gifUrl.trim()
    if (!/^https:\/\/[^\s]+$/i.test(url)) return setErr('Paste a full https:// GIF link.')
    setErr('')
    setImage(url)
    setGifUrl('')
  }

  const pickFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return
    setErr('')
    setBusy(true)
    try {
      const next = [...files]
      for (const file of Array.from(list).slice(0, 3)) {
        if (file.size > 8 * 1024 * 1024) {
          setErr(`“${file.name}” is too large (max 8 MB).`)
          continue
        }
        if (next.length >= 3) break
        const r = await upload(file)
        next.push({ url: r.url, name: r.name, size: r.size, type: r.type })
      }
      setFiles(next)
    } catch {
      setErr('Upload failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() && !image && files.length === 0) return
    act('chat.send', { to: peer, text, image, files })
    setText('')
    setImage('')
    setFiles([])
    setErr('')
  }

  const peerProfile = peer ? profileOf(board, peer) : null

  return (
    <div>
      <SectionHead title="💭 Team Chat" sub="Private space for quick talk. Choose the team room or one person.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Find a person…" />
      </SectionHead>

      <div className="chat-layout">
        <aside className="card chat-people">
          <button type="button" className={`chat-tab ${peer === '' ? 'on' : ''}`} onClick={() => setPeer('')}>
            <span className="chat-ico">👥</span>
            <span className="grow">
              <strong>ทุกคนในทีม</strong>
              <small>Team room · {members.length} online</small>
            </span>
          </button>
          <div className="chat-sep">DIRECT MESSAGES</div>
          {people.length === 0 ? <small className="muted">ยังไม่มีสมาชิกคนอื่น</small> : null}
          {people.map((n) => (
            <button key={n} type="button" className={`chat-tab ${peer === n ? 'on' : ''}`} onClick={() => setPeer(n)}>
              <Avatar name={n} size={30} src={profileOf(board, n)?.avatar} />
              <span className="grow">
                <strong>{n}</strong>
                <small>{onlineNames.has(n) ? '🟢 Online' : '⚪ Offline'}</small>
              </span>
            </button>
          ))}
        </aside>

        <section className="card chat-room">
          <div className="chat-head">
            {peer ? (
              <>
                <button type="button" className="avatar-btn" onClick={() => openProfile(peer)} title="View profile">
                  <Avatar name={peer} size={32} src={peerProfile?.avatar} />
                </button>
                <div className="grow">
                  <button type="button" className="name-btn" onClick={() => openProfile(peer)}>
                    <strong>{peer}</strong>
                  </button>
                  <small className="muted">{onlineNames.has(peer) ? '🟢 Online' : '⚪ Offline'}</small>
                </div>
              </>
            ) : (
              <>
                <span className="chat-ico big">👥</span>
                <div className="grow">
                  <strong>Team room</strong>
                  <small className="muted">Everyone on this board can read this chat</small>
                </div>
              </>
            )}
          </div>

          <div className="chat-list">
            {messages.length === 0 ? (
              <Empty
                icon="💭"
                title={peer ? `No messages with ${peer} yet` : 'No messages yet'}
                text={peer ? 'Say hello!' : 'Start the conversation with your team.'}
              />
            ) : (
              messages.map((m) => <Bubble key={m.id} m={m} ctx={ctx} me={me} peer={peer} openProfile={openProfile} />)
            )}
            <div ref={endRef} />
          </div>

          <form className="chat-compose" onSubmit={send}>
            {image ? (
              <div className="attach-preview">
                <img className="thumb wide" src={image} alt="Attachment preview" />
                <button type="button" className="btn small" onClick={() => setImage('')}>
                  REMOVE IMAGE
                </button>
              </div>
            ) : null}
            {files.length > 0 ? (
              <ul className="attach-list">
                {files.map((f) => (
                  <li key={f.url}>
                    📎 {f.name} <small>{fmtSize(f.size)}</small>
                    <button type="button" className="icon-btn" title="Remove file" onClick={() => setFiles(files.filter((x) => x.url !== f.url))}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="chat-input-row">
              <label className="btn file-btn" title="Send photo or GIF">
                🖼
                <input
                  type="file"
                  accept="image/*,image/gif"
                  className="sr-file"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    pickImage(f)
                    e.target.value = ''
                  }}
                />
              </label>
              <label className="btn file-btn" title="Send file">
                📎
                <input
                  type="file"
                  multiple
                  className="sr-file"
                  onChange={(e) => {
                    const list = e.target.files
                    pickFiles(list)
                    e.target.value = ''
                  }}
                />
              </label>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={peer ? `Message ${peer}…` : 'Message the team…'}
                maxLength={800}
                aria-label="Chat message"
              />
              <button type="submit" className="btn primary" disabled={busy || (!text.trim() && !image && files.length === 0)}>
                SEND
              </button>
            </div>
            <div className="row-inline gif-row">
              <input
                value={gifUrl}
                onChange={(e) => setGifUrl(e.target.value)}
                placeholder="🔗 วางลิงก์ GIF (https://…)"
                aria-label="GIF link"
              />
              <button type="button" className="btn small" onClick={addGifUrl} disabled={!gifUrl.trim()}>
                ADD GIF
              </button>
              {busy ? <small className="muted">Uploading…</small> : null}
              {err ? <small className="err">{err}</small> : null}
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}

function Bubble({
  m,
  ctx,
  me,
  peer,
  openProfile,
}: {
  m: ChatMessage
  ctx: Ctx
  me: string
  peer: string
  openProfile: (name: string) => void
}) {
  const { act, userId } = ctx
  const mine = isMine(m, me, userId)
  const av = profileOf(ctx.board, m.author, m.authorId)?.avatar
  return (
    <div className={`bubble-row ${mine ? 'mine' : ''}`}>
      {!mine ? (
        <button type="button" className="avatar-btn" onClick={() => openProfile(m.author)} title={`View ${m.author}'s profile`}>
          <Avatar name={m.author} size={26} src={av} />
        </button>
      ) : null}
      <div className="bubble">
        <div className="bubble-head">
          {!mine ? (
            <button type="button" className="name-btn" onClick={() => openProfile(m.author)}>
              <strong>{m.author}</strong>
            </button>
          ) : null}
          <small title={fullTime(m.createdAt)}>{relTime(m.createdAt)}</small>
          {!peer && !mine ? null : null}
          {mine ? (
            <button type="button" className="icon-btn tiny" title="Delete message" onClick={() => act('chat.delete', { id: m.id })}>
              🗑
            </button>
          ) : null}
        </div>
        {m.to && mine ? <small className="muted">ถึง {m.to}</small> : null}
        {m.text ? <p>{m.text}</p> : null}
        {m.image ? <ZoomImage src={m.image} className="post-img chat-img" alt="Chat image" /> : null}
        {m.files && m.files.length > 0 ? (
          <ul className="attach-list">
            {m.files.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noreferrer" download={f.name}>
                  📎 {f.name}
                </a>
                <small>{fmtSize(f.size)}</small>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  )
}
