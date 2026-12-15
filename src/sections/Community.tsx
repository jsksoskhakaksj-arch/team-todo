import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, Empty, SectionHead } from '../ui'
import { fullTime, relTime, type Post } from '../types'

export function Community({ ctx }: { ctx: Ctx }) {
  const { board, act, me, upload } = ctx
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')

  const pickImage = async (file?: File) => {
    if (!file) return
    if (file.size > 2.5 * 1024 * 1024) return setErr('Image is too large (max 2.5 MB).')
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

  const post = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() && !image) return
    act('post.add', { text, image })
    setText('')
    setImage('')
  }

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...board.posts]
      .filter(
        (p) =>
          !needle ||
          p.text.toLowerCase().includes(needle) ||
          p.author.toLowerCase().includes(needle) ||
          p.comments.some((c) => c.text.toLowerCase().includes(needle)),
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt)
  }, [board.posts, q])

  return (
    <div>
      <SectionHead title="💬 Community" sub="An open space for the team. Post anything — it stays here.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search posts…" />
      </SectionHead>

      <form className="card composer" onSubmit={post}>
        <div className="row-inline">
          <Avatar name={me} size={34} />
          <strong>{me}</strong>
          <small>sharing with the team</small>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="What's on your mind?"
          maxLength={1200}
          aria-label="New post"
        />
        {image ? <img className="thumb wide" src={image} alt="Attachment preview" /> : null}
        <div className="form-foot">
          <label className="btn file-btn">
            🖼 PHOTO
            <input type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0])} hidden />
          </label>
          {image ? (
            <button type="button" className="btn" onClick={() => setImage('')}>
              REMOVE PHOTO
            </button>
          ) : null}
          {busy ? <small className="muted">Uploading…</small> : null}
          {err ? <small className="err">{err}</small> : null}
          <button type="submit" className="btn primary" disabled={busy || (!text.trim() && !image)}>
            POST
          </button>
        </div>
      </form>

      {list.length === 0 ? (
        <Empty
          icon={q ? '🔍' : '🫧'}
          title={q ? 'No posts match your search' : 'No posts yet'}
          text={q ? 'Try another word.' : 'Be the first to say something.'}
        />
      ) : (
        <div className="stack">
          {list.map((p) => (
            <PostCard key={p.id} p={p} ctx={ctx} me={me} />
          ))}
        </div>
      )}
    </div>
  )
}

function PostCard({ p, ctx, me }: { p: Post; ctx: Ctx; me: string }) {
  const { act } = ctx
  const [comment, setComment] = useState('')
  const [replyTo, setReplyTo] = useState<{ id: string; author: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(p.text)
  const [showAll, setShowAll] = useState(false)

  const liked = p.likes.includes(me)
  const top = p.comments.filter((c) => !c.parent)
  const shown = showAll ? top : top.slice(0, 3)
  const repliesOf = (id: string) => p.comments.filter((c) => c.parent === id)

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (!comment.trim()) return
    act('post.comment', { id: p.id, text: comment, parent: replyTo?.id || '' })
    setComment('')
    setReplyTo(null)
  }

  return (
    <article className={`card post-card ${p.pinned ? 'pinned' : ''}`}>
      <div className="post-head">
        <Avatar name={p.author} size={36} />
        <div className="grow">
          <div className="row-inline">
            <strong>{p.author}</strong>
            <small title={fullTime(p.createdAt)}>{relTime(p.createdAt)}</small>
            {p.editedAt ? <small className="muted">· edited</small> : null}
            {p.pinned ? <span className="tag pin">📌 PINNED</span> : null}
          </div>
        </div>
        <button type="button" className="icon-btn" title={p.pinned ? 'Unpin' : 'Pin'} onClick={() => act('post.update', { id: p.id, pinned: !p.pinned })}>
          📌
        </button>
      </div>

      {editing ? (
        <form
          className="inline-edit"
          onSubmit={(e) => {
            e.preventDefault()
            if (draft.trim()) act('post.update', { id: p.id, text: draft })
            setEditing(false)
          }}
        >
          <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1200} />
          <div className="form-foot">
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              CANCEL
            </button>
            <button type="submit" className="btn primary">
              SAVE
            </button>
          </div>
        </form>
      ) : (
        p.text && <p className="post-text">{p.text}</p>
      )}

      {p.image ? <img className="post-img" src={p.image} alt="" loading="lazy" /> : null}

      <div className="react-row">
        <button type="button" className={`react ${liked ? 'on' : ''}`} onClick={() => act('post.like', { id: p.id })}>
          {liked ? '❤️' : '🤍'} {p.likes.length > 0 ? p.likes.length : ''}
        </button>
        <button
          type="button"
          className="react"
          onClick={() => {
            setReplyTo(null)
            setComment('')
            ;(document.getElementById('c-' + p.id) as HTMLInputElement | null)?.focus()
          }}
        >
          💬 {p.comments.length > 0 ? p.comments.length : ''}
        </button>
        <span className="spacer" />
        <button type="button" className="icon-btn" onClick={() => { setDraft(p.text); setEditing((v) => !v) }} title="Edit">
          ✎
        </button>
        <button type="button" className="icon-btn" onClick={() => act('post.archive', { id: p.id })} title="Archive">
          🗄
        </button>
        <button
          type="button"
          className="icon-btn danger"
          title="Delete"
          onClick={() => {
            if (window.confirm('Delete this post permanently?')) act('post.delete', { id: p.id })
          }}
        >
          🗑
        </button>
      </div>

      {(top.length > 0 || shown.length > 0) && (
        <div className="comments">
          <ul>
            {shown.map((c) => (
              <li key={c.id} className="c-item">
                <Avatar name={c.author} size={22} />
                <div className="grow">
                  <strong>{c.author}</strong>
                  <small>{relTime(c.createdAt)}</small>
                  <p>{c.text}</p>
                  <button type="button" className="reply-btn" onClick={() => setReplyTo({ id: c.id, author: c.author })}>
                    Reply
                  </button>
                  {repliesOf(c.id).map((r) => (
                    <div key={r.id} className="reply">
                      <Avatar name={r.author} size={18} />
                      <div>
                        <strong>{r.author}</strong> <small>{relTime(r.createdAt)}</small>
                        <p>{r.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {!showAll && top.length > 3 ? (
            <button type="button" className="link" onClick={() => setShowAll(true)}>
              Show {top.length - 3} more comment{top.length - 3 > 1 ? 's' : ''}
            </button>
          ) : null}
        </div>
      )}

      <form className="comment-form" onSubmit={send}>
        <Avatar name={me} size={22} />
        {replyTo ? (
          <span className="replying">
            Replying to {replyTo.author}
            <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
              ✕
            </button>
          </span>
        ) : null}
        <input
          id={'c-' + p.id}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={replyTo ? `Reply to ${replyTo.author}…` : 'Write a comment…'}
          maxLength={600}
        />
        <button type="submit" className="btn primary small" disabled={!comment.trim()}>
          SEND
        </button>
      </form>
    </article>
  )
}
