import { useState } from 'react'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Avatar, Emo, Empty, SectionHead } from '../ui'
import { ZoomImage } from '../ImageBox'
import { ExpandableText, RichText } from '../RichText'
import { fullTime, isMine, PRIORITY_LABEL, profileOf, REACTIONS, relTime, type AnnPriority, type Announcement } from '../types'

export function Announcements({ ctx }: { ctx: Ctx }) {
  const { board, act, me, upload, role } = ctx
  const staff = role === 'admin' || role === 'advisor'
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

      {staff ? (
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
      ) : (
        <div className="card form-card">
          <p className="muted">🔒 เฉพาะ Admin และที่ปรึกษาเท่านั้นที่จัดการประกาศได้</p>
        </div>
      )}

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
  const { act, openProfile, upload, userId, role } = ctx
  const staff = role === 'admin' || role === 'advisor'
  const mine = isMine(a, me, userId)
  const avOf = (name: string, id?: string) => profileOf(ctx.board, name, id)?.avatar
  const mineComment = (c: { author: string; authorId?: string }) =>
    (Boolean(c.authorId) && c.authorId === userId) || c.author === me

  const [comment, setComment] = useState('')
  const [replyTo, setReplyTo] = useState<{ id: string; author: string } | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({})
  const [commentImage, setCommentImage] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [commentErr, setCommentErr] = useState('')
  const [showGif, setShowGif] = useState(false)
  const [gifInput, setGifInput] = useState('')
  const [openComments, setOpenComments] = useState(false)

  const [editing, setEditing] = useState(false)
  const [t, setT] = useState(a.title)
  const [d, setD] = useState(a.desc)

  const all = a.comments || []
  const top = all.filter((c) => !c.parent)
  const shown = showAll ? top : top.slice(0, 3)
  const repliesOf = (id: string) => all.filter((c) => c.parent === id)
  const hidden = showAll ? 0 : top.slice(3).reduce((n, c) => n + 1 + repliesOf(c.id).length, 0)

  const pickCommentImage = async (file?: File) => {
    if (!file) return
    if (file.size > 25 * 1024 * 1024) {
      setCommentErr('Image is too large (max 25 MB).')
      return
    }
    setCommentBusy(true)
    setCommentErr('')
    try {
      const r = await upload(file)
      setCommentImage(r.url)
    } catch {
      setCommentErr('Upload failed. Try again.')
    } finally {
      setCommentBusy(false)
    }
  }

  const addCommentGif = () => {
    const url = gifInput.trim()
    if (!/^https:\/\/[^\s]+$/i.test(url)) return setCommentErr('Paste a full https:// GIF link.')
    setCommentErr('')
    setCommentImage(url)
    setGifInput('')
    setShowGif(false)
  }

  return (
    <article className={`card ann-card prio-${a.priority} ${a.pinned ? 'pinned' : ''}`}>
      <div className="ann-head">
        <button type="button" className="avatar-btn" onClick={() => openProfile(a.author)} title={`View ${a.author}'s profile`}>
          <Avatar name={a.author} size={32} src={avOf(a.author, a.authorId)} />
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
        {staff ? (
          <button
            type="button"
            className={`icon-btn pin-btn ${a.pinned ? 'on' : ''}`}
            onClick={() => act('ann.update', { id: a.id, pinned: !a.pinned })}
            title={a.pinned ? 'Unpin (Admin / Advisor)' : 'Pin to top (Admin / Advisor)'}
            aria-pressed={a.pinned}
          >
            <Emo k="pin" />
          </button>
        ) : null}
        {mine || staff ? (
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
              onClick={async () => {
                const ok = await askConfirm(`ลบประกาศ "${a.title}"? ลบแล้วกู้คืนไม่ได้`)
                if (ok) act('ann.delete', { id: a.id })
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
        {all.length > 0 ? (
          <>
            <button
              type="button"
              className={`comments-toggle ${openComments ? 'on' : ''}`}
              aria-expanded={openComments}
              onClick={() => setOpenComments((v) => !v)}
            >
              {openComments ? '▲ ซ่อนความคิดเห็น' : `💬 ดูความคิดเห็น (${all.length})`}
            </button>
            {openComments && top.length > 0 ? (
              <>
                <ul>
                  {shown.map((c) => (
                    <li key={c.id} className="c-item">
                      <Avatar name={c.author} size={22} src={avOf(c.author, c.authorId)} />
                      <div className="grow">
                        <strong>{c.author}</strong>
                        <small>{relTime(c.createdAt)}</small>
                        {c.text ? <p><RichText text={c.text} /></p> : null}
                        {c.image ? <ZoomImage src={c.image} className="post-img comment-img" alt="Comment image" /> : null}
                        <button type="button" className="reply-btn" onClick={() => setReplyTo({ id: c.id, author: c.author })}>
                          Reply
                        </button>
                        {mineComment(c) ? (
                          <button
                            type="button"
                            className="reply-btn"
                            title="Delete comment"
                            onClick={async () => {
                              const ok = await askConfirm('ลบคอมเมนต์นี้? ลบแล้วกู้คืนไม่ได้', { title: 'ลบคอมเมนต์?' })
                              if (ok) act('ann.comment.delete', { id: a.id, commentId: c.id })
                            }}
                          >
                            🗑
                          </button>
                        ) : null}
                        {repliesOf(c.id).length > 0 ? (
                          <button
                            type="button"
                            className="reply-btn reply-toggle"
                            onClick={() => setOpenReplies((v) => ({ ...v, [c.id]: !v[c.id] }))}
                          >
                            {openReplies[c.id]
                              ? `ซ่อนการตอบกลับ (${repliesOf(c.id).length})`
                              : `ดูการตอบกลับ (${repliesOf(c.id).length})`}
                          </button>
                        ) : null}
                        {openReplies[c.id]
                          ? repliesOf(c.id).map((r) => (
                              <div key={r.id} className="reply">
                                <Avatar name={r.author} size={18} src={avOf(r.author, r.authorId)} />
                                <div>
                                  <strong>{r.author}</strong> <small>{relTime(r.createdAt)}</small>
                                  {r.text ? <p><RichText text={r.text} /></p> : null}
                                  {r.image ? <ZoomImage src={r.image} className="post-img comment-img" alt="Reply image" /> : null}
                                  {mineComment(r) ? (
                                    <button
                                      type="button"
                                      className="reply-btn"
                                      title="Delete comment"
                                      onClick={async () => {
                                        const ok = await askConfirm('ลบคอมเมนต์นี้? ลบแล้วกู้คืนไม่ได้', { title: 'ลบคอมเมนต์?' })
                                        if (ok) act('ann.comment.delete', { id: a.id, commentId: r.id })
                                      }}
                                    >
                                      🗑
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            ))
                          : null}
                      </div>
                    </li>
                  ))}
                </ul>
                {!showAll && hidden > 0 ? (
                  <button type="button" className="link" onClick={() => setShowAll(true)}>
                    Show {hidden} more comment{hidden > 1 ? 's' : ''}
                  </button>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}

        <form
          className="comment-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!comment.trim() && !commentImage) return
            act('ann.comment', {
              id: a.id,
              text: comment,
              parent: replyTo?.id || '',
              image: commentImage,
            })
            setComment('')
            setCommentImage('')
            setCommentErr('')
            setReplyTo(null)
          }}
        >
          <Avatar name={me} size={22} src={avOf(me, userId)} />
          {replyTo ? (
            <span className="replying">
              Replying to {replyTo.author}
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                ✕
              </button>
            </span>
          ) : null}
          {commentImage ? (
            <span className="comment-photo">
              <img src={commentImage} alt="Comment image preview" />
              <button type="button" onClick={() => setCommentImage('')} aria-label="Remove image">
                ✕
              </button>
            </span>
          ) : null}
          <input
            id={'ac-' + a.id}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={replyTo ? `Reply to ${replyTo.author}…` : 'Write a comment…'}
            maxLength={600}
          />
          <label className="btn small file-btn" title="Add a picture or GIF to your comment">
            {commentBusy ? '…' : '🖼'}
            <input
              type="file"
              accept="image/*"
              className="sr-file"
              disabled={commentBusy}
              onChange={(e) => {
                pickCommentImage(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          <button
            type="button"
            className={`btn small file-btn ${showGif ? 'on' : ''}`}
            title="Add a GIF from a link"
            aria-pressed={showGif}
            onClick={() => setShowGif((v) => !v)}
          >
            GIF
          </button>
          {showGif ? (
            <div className="row-inline gif-row comment-gif-row">
              <input
                value={gifInput}
                onChange={(e) => setGifInput(e.target.value)}
                placeholder="🔗 วางลิงก์ GIF (https://…) แล้วกด ADD GIF"
                aria-label="GIF link for your comment"
              />
              <button type="button" className="btn small" onClick={addCommentGif} disabled={!gifInput.trim()}>
                ADD GIF
              </button>
            </div>
          ) : null}
          {commentErr ? <small className="err">{commentErr}</small> : null}
          <button
            type="submit"
            className="btn primary small"
            disabled={commentBusy || (!comment.trim() && !commentImage)}
          >
            SEND
          </button>
        </form>
        {all.length ? <small className="muted">{all.length} comment{all.length > 1 ? 's' : ''}</small> : null}
      </div>
      <span className="sr-only">{fullTime(a.createdAt)}</span>
    </article>
  )
}
