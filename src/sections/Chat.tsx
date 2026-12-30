import { useEffect, useMemo, useRef, useState } from 'react'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Avatar, Emo, Empty, SectionHead, useMinuteTick } from '../ui'
import { ZoomImage } from '../ImageBox'
import { RichText } from '../RichText'
import { fmtSize, fullTime, idLinkOf, isMine, presenceText, profileOf, relTime, userIdOf, type Attachment, type ChatMessage } from '../types'

const MAX_VOICE_SEC = 120
const VOICE_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

/** Short text for a quoted message. */
function snippet(m?: ChatMessage) {
  if (!m) return 'ข้อความนี้ถูกลบแล้ว'
  if (m.text) return m.text
  if (m.image) return '🖼 รูปภาพ'
  if (m.audio) return '🎤 ข้อความเสียง'
  if (m.files && m.files.length) return '📎 ' + m.files[0].name
  return ''
}

function voiceExt(type: string) {
  if (type.includes('mp4')) return 'm4a'
  if (type.includes('ogg')) return 'ogg'
  return 'webm'
}

export function Chat({ ctx, initialPeer = '' }: { ctx: Ctx; initialPeer?: string }) {
  const { board, members, me, act, upload, openProfile, userId } = ctx
  const [peer, setPeer] = useState<string>(initialPeer) // '' = team chat, name = direct chat
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [gifUrl, setGifUrl] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [audio, setAudio] = useState<Attachment | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const endRef = useRef<HTMLDivElement | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | undefined>(undefined)
  const startedRef = useRef(0)
  const discardRef = useRef(false)
  const unmountedRef = useRef(false)

  const people = useMemo(() => {
    const names = new Set<string>()
    for (const m of members) names.add(m.name)
    for (const m of board.members || []) names.add(m.name)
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
  }, [board.profiles, board.members, board.chat, members, me, q])

  const onlineNames = useMemo(() => new Set(members.map((m) => m.name)), [members])
  const onlineIds = useMemo(() => new Set(members.map((m) => m.id)), [members])
  useMinuteTick()
  // Alternate id linked to a person, so everyone sees both ids are one person.
  const altNameOf = (n: string) => {
    const id = userIdOf(ctx, n)
    const link = idLinkOf(board, id)
    if (!link) return ''
    return nameOfId(link.otherId)
  }
  // Online now, last online, “ห้ามรบกวน”, or '' when the person hides it.
  const statusText = (n: string) => {
    const id = userIdOf(ctx, n)
    // Online only when this person's own user id is connected; a linked
    // alternate id is another device with its own status.
    const online = id ? onlineIds.has(id) : onlineNames.has(n)
    return presenceText(board, n, id || undefined, online, 'Online')
  }
  const personLine = (n: string) =>
    [statusText(n), altNameOf(n) ? `🔗 ไอดีเดียวกันกับ ${altNameOf(n)}` : ''].filter(Boolean).join(' · ')

  // Name of a reader id, so team chat can show who has read a message.
  const nameOfId = (id: string) => {
    const live = members.find((m) => m.id === id)
    if (live) return live.name
    const saved = (board.members || []).find((m) => m.id === id)
    if (saved) return saved.name
    const prof = Object.values(board.profiles || {}).find((p) => p.userId === id)
    return prof?.name || '?'
  }

  const messages = useMemo(() => {
    const all = board.chat || []
    if (!peer) return all.filter((m) => !m.to)
    return all.filter(
      (m) => (m.author === me && m.to === peer) || (m.author === peer && m.to === me),
    )
  }, [board.chat, peer, me])

  // A notification can open this chat straight into a direct conversation.
  useEffect(() => {
    setPeer(initialPeer)
    setReplyTo(null)
  }, [initialPeer])

  // Reading a room tells the sender that their messages were read.
  const hasUnreadHere = useMemo(
    () => messages.some((m) => !isMine(m, me, userId) && !(m.readBy || []).includes(userId)),
    [messages, me, userId],
  )
  useEffect(() => {
    if (hasUnreadHere) act('chat.read', { room: peer })
  }, [hasUnreadHere, peer, act])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, peer])

  // Stop the microphone and timers when the chat unmounts.
  useEffect(() => {
    return () => {
      unmountedRef.current = true
      discardRef.current = true
      const rec = recRef.current
      try {
        if (rec && rec.state !== 'inactive') rec.stop()
      } catch {}
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = undefined
    }
  }, [])

  const pickImage = async (file?: File) => {
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return setErr('Image is too large (max 25 MB).')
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
        if (file.size > 25 * 1024 * 1024) {
          setErr(`“${file.name}” is too large (max 25 MB).`)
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

  const stopMic = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = undefined
  }

  const stopRecording = () => {
    const rec = recRef.current
    try {
      if (rec && rec.state !== 'inactive') rec.stop()
    } catch {}
  }

  const cancelRecording = () => {
    discardRef.current = true
    chunksRef.current = []
    stopRecording()
  }

  const startRecording = async () => {
    if (recording || busy) return
    setErr('')
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErr('Voice recording is not supported in this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = VOICE_TYPES.find((t) => {
        try {
          return MediaRecorder.isTypeSupported(t)
        } catch {
          return false
        }
      })
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recRef.current = rec
      chunksRef.current = []
      discardRef.current = false
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0 && !discardRef.current) chunksRef.current.push(ev.data)
      }
      rec.onstop = async () => {
        stopMic()
        if (unmountedRef.current) return
        setRecording(false)
        const discard = discardRef.current
        discardRef.current = false
        const chunks = chunksRef.current
        chunksRef.current = []
        if (discard) return
        const type = String(rec.mimeType || mimeType || 'audio/webm').split(';')[0] || 'audio/webm'
        const blob = new Blob(chunks, { type })
        if (blob.size < 300) {
          setErr('Recording was too short. Try again.')
          return
        }
        if (blob.size > 9 * 1024 * 1024) {
          setErr('Voice message is too large. Record a shorter one.')
          return
        }
        setBusy(true)
        try {
          const file = new File([blob], `voice-${Date.now()}.${voiceExt(type)}`, { type })
          const r = await upload(file)
          if (!unmountedRef.current) {
            setAudio({ url: r.url, name: r.name, size: r.size, type: r.type })
          }
        } catch {
          setErr('Upload failed. Try again.')
        } finally {
          if (!unmountedRef.current) setBusy(false)
        }
      }
      rec.start()
      startedRef.current = Date.now()
      setRecSec(0)
      setRecording(true)
      timerRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedRef.current) / 1000)
        setRecSec(s)
        if (s >= MAX_VOICE_SEC) stopRecording()
      }, 500)
    } catch {
      stopMic()
      setRecording(false)
      setErr('Cannot use the microphone. Allow microphone access and try again.')
    }
  }

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (recording) return
    if (!text.trim() && !image && files.length === 0 && !audio) return
    act('chat.send', { to: peer, text, image, files, audio, replyTo: replyTo?.id || '' })
    setText('')
    setImage('')
    setFiles([])
    setAudio(null)
    setReplyTo(null)
    setErr('')
  }

  const peerProfile = peer ? profileOf(board, peer) : null
  const hasContent = !!text.trim() || !!image || files.length > 0 || !!audio

  return (
    <div>
      <SectionHead title="💭 Team Chat" sub="Private space for quick talk. Choose the team room or one person.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Find a person…" />
      </SectionHead>

      <div className="chat-layout">
        <aside className="card chat-people">
          <button type="button" className={`chat-tab ${peer === '' ? 'on' : ''}`} onClick={() => { setPeer(''); setReplyTo(null) }}>
            <span className="chat-ico">
              <Emo k="people" />
            </span>
            <span className="grow">
              <strong>ทุกคนในทีม</strong>
              <small>Team room · {onlineNames.size} online</small>
            </span>
          </button>
          <div className="chat-sep">DIRECT MESSAGES</div>
          {people.length === 0 ? <small className="muted">ยังไม่มีสมาชิกคนอื่น</small> : null}
          {people.map((n) => (
            <button key={n} type="button" className={`chat-tab ${peer === n ? 'on' : ''}`} onClick={() => { setPeer(n); setReplyTo(null) }}>
              <Avatar name={n} size={30} src={profileOf(board, n)?.avatar} />
              <span className="grow">
                <strong>{n}</strong>
                {personLine(n) ? <small>{personLine(n)}</small> : null}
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
                  {personLine(peer) ? <small className="muted">{personLine(peer)}</small> : null}
                </div>
              </>
            ) : (
              <>
                <span className="chat-ico big">
                  <Emo k="people" />
                </span>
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
              messages.map((m) => (
                <Bubble
                  key={m.id}
                  m={m}
                  ctx={ctx}
                  me={me}
                  peer={peer}
                  openProfile={openProfile}
                  quoted={m.replyTo ? messages.find((x) => x.id === m.replyTo) : undefined}
                  onReply={setReplyTo}
                  nameOfId={nameOfId}
                />
              ))
            )}
            <div ref={endRef} />
          </div>

          <form className="chat-compose" onSubmit={send}>
            {replyTo ? (
              <div className="replying chat-reply-bar">
                <span className="chat-reply-text">
                  ↩ ตอบกลับ <strong>{replyTo.author}</strong>: {snippet(replyTo).slice(0, 60)}
                </span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                  ✕
                </button>
              </div>
            ) : null}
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
            {audio ? (
              <div className="voice-preview">
                <audio controls src={audio.url} />
                <small className="muted">{fmtSize(audio.size)}</small>
                <button type="button" className="btn small" onClick={() => setAudio(null)}>
                  REMOVE VOICE
                </button>
              </div>
            ) : null}
            {recording ? (
              <div className="rec-bar">
                <span className="rec-dot" />
                <span>
                  กำลังอัดเสียง… {String(Math.floor(recSec / 60)).padStart(2, '0')}:{String(recSec % 60).padStart(2, '0')}
                </span>
                <span className="spacer" />
                <button type="button" className="btn small" onClick={cancelRecording}>
                  CANCEL
                </button>
                <button type="button" className="btn small primary" onClick={stopRecording}>
                  ⏹ STOP
                </button>
              </div>
            ) : null}
            <div className="chat-input-row">
              <button
                type="button"
                className={`btn file-btn rec-btn ${recording ? 'on' : ''}`}
                title={recording ? 'Stop recording' : 'Record voice message'}
                aria-label={recording ? 'Stop recording' : 'Record voice message'}
                onClick={recording ? stopRecording : startRecording}
                disabled={busy}
              >
                {recording ? '⏹' : '🎤'}
              </button>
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
              <button type="submit" className="btn primary" disabled={busy || recording || !hasContent}>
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
  quoted,
  onReply,
  nameOfId,
}: {
  m: ChatMessage
  ctx: Ctx
  me: string
  peer: string
  openProfile: (name: string) => void
  quoted?: ChatMessage
  onReply: (m: ChatMessage) => void
  nameOfId: (id: string) => string
}) {
  const { act, userId } = ctx
  const mine = isMine(m, me, userId)
  const av = profileOf(ctx.board, m.author, m.authorId)?.avatar
  const readerIds = (m.readBy || []).filter((id) => id !== m.authorId && id !== userId)
  const readerNames = readerIds.map(nameOfId).filter(Boolean)
  const shownNames = readerNames.slice(0, 3)
  // Team chat says who read; a direct chat only needs to know that it was read.
  const readerText = shownNames.length
    ? !peer
      ? `✓✓ อ่านแล้ว: ${shownNames.join(', ')}${readerNames.length > 3 ? ` +${readerNames.length - 3}` : ''}`
      : '✓✓ อ่านแล้ว'
    : ''
  // Everyone sees the readers, not only the sender, so the team knows who
  // has caught up with the room.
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
          {readerIds.length ? (
            <small className="read-receipt read" title={`อ่านแล้ว: ${readerNames.join(', ')}`}>
              {readerText}
            </small>
          ) : mine ? (
            <small className="read-receipt" title="ยังไม่มีใครอ่าน">
              ✓ ส่งแล้ว
            </small>
          ) : null}
          <button
            type="button"
            className="icon-btn tiny bubble-reply"
            title="Reply to this message"
            aria-label={`Reply to ${m.author}`}
            onClick={() => onReply(m)}
          >
            ↩
          </button>
          {mine ? (
            <button
              type="button"
              className="icon-btn tiny"
              title="Delete message"
              onClick={async () => {
                const ok = await askConfirm('ลบข้อความนี้? ลบแล้วกู้คืนไม่ได้', { title: 'ลบข้อความ?' })
                if (ok) act('chat.delete', { id: m.id })
              }}
            >
              🗑
            </button>
          ) : null}
        </div>
        {m.to && mine ? <small className="muted">ถึง {m.to}</small> : null}
        {m.replyTo ? (
          <div className="bubble-quote">
            <strong>{quoted ? quoted.author : 'ข้อความที่ถูกลบ'}</strong>
            <span>{snippet(quoted)}</span>
          </div>
        ) : null}
        {m.text ? (
          <p>
            <RichText text={m.text} />
          </p>
        ) : null}
        {m.image ? <ZoomImage src={m.image} className="post-img chat-img" alt="Chat image" /> : null}
        {m.audio ? (
          <div className="voice-msg">
            <audio controls preload="metadata" src={m.audio.url} />
            <a className="voice-dl" href={m.audio.url} download={m.audio.name} title="Download voice message" aria-label="Download voice message">
              ⬇
            </a>
          </div>
        ) : null}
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
