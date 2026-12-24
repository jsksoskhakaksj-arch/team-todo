import { useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, Emo, Empty, SectionHead } from '../ui'
import { ZoomImage } from '../ImageBox'
import { ExpandableText, RichText } from '../RichText'
import { fullTime, isMine, PRIORITY_LABEL, profileOf, REACTIONS, relTime, type AnnPriority, type Announcement, type Comment } from '../types'
import { commentMeta, commentSummary, DuplicateWarn, findDuplicateComments, flashDupeTarget } from '../duplicates'

export function Announcements({ ctx }: { ctx: Ctx }) {
  const { board, act, me, upload } = ctx
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [priority, setPriority] = useState<AnnPriority>('normal')
  const [image, setImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const pickImage = async (file?: File) => {
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return setErr('Image is too large (max 25 MB).')
    setBusy(true)
    setErr('')
    try {
      const r = await upload(file)
      setImage(r.url)
    } catch {
      setErr('Upload failed. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    act('ann.add', { title, desc, priority, image })
    setTitle('')
    setDesc('')
    setPriority('normal')
    setImage('')
  }

  const list = [...board.announcements].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt,
  )

  return (
    <div>
      <SectionHead title="📢 Announcements" sub="News for the whole team. Pinned posts stay on top." />

      <form className="card form-card" onSubmit={submit}>
        <div className="form-grid">
          <label className="f-title">
            <span>TITLE *</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What is the news?" maxLength={140} />
          </label>
          <label>
            <span>PRIORITY</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value as AnnPriority)}>
              {(['normal', 'important', 'urgent'] as AnnPriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="f-full">
            <span>MESSAGE</span>
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Write the details…" maxLength={2000} />
          </label>
        </div>
        <div className="form-foot">
          <label className="btn file-btn">
            {image ? '🖼 CHANGE IMAGE' : '🖼 ADD IMAGE'}
            <input
              type="file"
              accept="image/*"
              className="sr-file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                pickImage(f)
                e.target.value = ''
              }}
            />
          </label>
          {image ? <img className="thumb" src={image} alt="Announcement attachment" /> : null}
          {busy ? <small className="muted">Uploading…</small> : null}
          {err ? <small className="err">{err}</small> : null}
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            PUBLISH
          </button>
        </div>
      </form>

      {list.length === 0 ? (
        <Empty icon="📭" title="No announcements yet" text="Publish the first one above." />
      ) : (
        <div className="stack">
          {list.map((a) => (
            <AnnCard key={a.id} a={a} ctx={ctx} me={me} />
          ))}
        </div>
      )}
    </div>
  )
}

function AnnCard({ a, ctx, me }: { a: Announcement; ctx: Ctx; me: string }) {
  const { act, openProfile, isOwner } = ctx
  const mine = isMine(a, me, ctx.userId)
  const [comment, setComment] = useState('')
  const [dupes, setDupes] = useState<Comment[] | null>(null)
  const [editing, setEditing] = useState(false)
  const [t, setT] = useState(a.title)
  const [d, setD] = useState(a.desc)

  const sendComment = () => {
    if (!comment.trim()) return
    act('ann.comment', { id: a.id, text: comment })
    setComment('')
    setDupes(null)
  }

  return (
    <article className={`card ann-card prio-${a.priority} ${a.pinned ? 'pinned' : ''}`}>
      <div className="ann-head">
        <button type="button" className="avatar-btn" onClick={() => openProfile(a.author)} title={`View ${a.author}'s profile`}>
          <Avatar name={a.author} size={32} src={profileOf(ctx.board, a.author, a.authorId)?.avatar} />
        </button>
        <div className="grow">
          <div className="row-inline">
            <button type="button" className="name-btn" onClick={() => openProfile(a.author)}>
              <strong>{a.author}</strong>
            </button>
            <small>{relTime(a.createdAt)}</small>
            {a.pinned ? <span className="tag pin">
                <Emo k="pin" /> PINNED
              </span> : null}
            <span className={`prio-tag ${a.priority}`}>{PRIORITY_LABEL[a.priority]}</span>
          </div>
          {!editing ? (
            <>
              <h3>{a.title}</h3>
              {a.desc ? <ExpandableText text={a.desc} className="ann-desc" max={300} /> : null}
            </>
          ) : null}
        </div>
      </div>

      {editing ? (
        <form
          className="inline-edit"
          onSubmit={(e) => {
            e.preventDefault()
            if (t.trim()) act('ann.update', { id: a.id, title: t, desc: d })
            setEditing(false)
          }}
        >
          <input value={t} onChange={(e) => setT(e.target.value)} maxLength={140} />
          <textarea rows={2} value={d} onChange={(e) => setD(e.target.value)} maxLength={2000} />
          <div className="form-foot">
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              CANCEL
            </button>
            <button type="submit" className="btn primary">
              SAVE
            </button>
          </div>
        </form>
      ) : null}

      {a.image ? <ZoomImage src={a.image} className="ann-img" alt="Announcement image" /> : null}

      <div className="react-row">
        {REACTIONS.map((emoji) => {
          const who = a.reactions?.[emoji] || []
          const mineReact = who.includes(me)
          return (
            <button
              key={emoji}
              type="button"
              className={`react ${mineReact ? 'on' : ''}`}
              onClick={() => act('ann.react', { id: a.id, emoji })}
              title={who.join(', ') || 'React'}
            >
              {emoji} {who.length > 0 ? who.length : ''}
            </button>
          )
        })}
        <span className="spacer" />
        {isOwner ? (
          <button
            type="button"
            className={`icon-btn pin-btn ${a.pinned ? 'on' : ''}`}
            onClick={() => act('ann.update', { id: a.id, pinned: !a.pinned })}
            title={a.pinned ? 'Unpin (link owner)' : 'Pin to top (link owner only)'}
            aria-pressed={a.pinned}
          >
            <Emo k="pin" />
          </button>
        ) : null}
        {mine ? (
          <>
            <button type="button" className="icon-btn" onClick={() => setEditing((v) => !v)} title="Edit">
              ✎
            </button>
            <button type="button" className="icon-btn" onClick={() => act('ann.archive', { id: a.id })} title="Archive">
              🗄
            </button>
            <button
              type="button"
              className="icon-btn danger"
              title="Delete"
              onClick={() => {
                if (window.confirm('Delete this announcement permanently?')) act('ann.delete', { id: a.id })
              }}
            >
              🗑
            </button>
          </>
        ) : (
          <small className="muted owner-note">🔒 แก้ได้เฉพาะเจ้าของ</small>
        )}
      </div>

      <div className="comments">
        {(a.comments || []).length > 0 ? (
          <ul>
            {a.comments.map((c) => (
              <li key={c.id} id={'cm-' + c.id}>
                <Avatar name={c.author} size={22} src={profileOf(ctx.board, c.author, c.authorId)?.avatar} />
                <div>
                  <strong>{c.author}</strong>
                  <small>{relTime(c.createdAt)}</small>
                  <p><RichText text={c.text} /></p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {dupes ? (
          <div className="comment-dupe">
            <DuplicateWarn
              heading="พบความคิดเห็นที่อาจซ้ำ"
              badge="อาจเป็นคอมเมนต์เดียวกัน"
              openLabel="เปิดดูคอมเมนต์เดิม"
              confirmLabel="ยืนยันส่งคอมเมนต์ใหม่"
              onCancel={() => setDupes(null)}
              onConfirm={sendComment}
              rows={dupes.map((c) => ({
                key: c.id,
                title: commentSummary(c),
                meta: commentMeta(c),
                onOpen: () => flashDupeTarget('cm-' + c.id),
              }))}
            />
          </div>
        ) : null}
        <form
          className="comment-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!comment.trim()) return
            const found = findDuplicateComments(a.comments || [], comment)
            if (found.length > 0) {
              setDupes(found.map((f) => f.comment))
              return
            }
            sendComment()
          }}
        >
          <Avatar name={me} size={22} src={profileOf(ctx.board, me, ctx.userId)?.avatar} />
          <input
            value={comment}
            onChange={(e) => {
              setComment(e.target.value)
              setDupes(null)
            }}
            placeholder="Write a comment…"
            maxLength={600}
          />
          <button type="submit" className="btn primary small" disabled={!comment.trim()}>
            SEND
          </button>
        </form>
        {a.comments?.length ? <small className="muted">{a.comments.length} comment{a.comments.length > 1 ? 's' : ''}</small> : null}
      </div>
      <span className="sr-only">{fullTime(a.createdAt)}</span>
    </article>
  )
}
