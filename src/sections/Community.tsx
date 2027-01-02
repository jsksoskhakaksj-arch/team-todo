import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Avatar, Emo, Empty, SectionHead } from '../ui'
import { ZoomImage } from '../ImageBox'
import { ExpandableText, RichText } from '../RichText'
import { fmtSize, fullTime, isMine, POST_CATS, profileOf, relTime, type Attachment, type Post, type PostCat } from '../types'

const MAX_FILE = 25 * 1024 * 1024
const avOf = (ctx: Ctx, name: string, userId?: string) => profileOf(ctx.board, name, userId)?.avatar

export function Community({ ctx }: { ctx: Ctx }) {
  const { board, act, me, upload, openProfile, role, userId } = ctx
  const isAdmin = role === 'admin'
  const approvals = board.approvals || []
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [gifUrl, setGifUrl] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [cat, setCat] = useState<PostCat>('fun')
  const [tab, setTab] = useState<'all' | 'pinned' | PostCat>('all')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')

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
      for (const file of Array.from(list).slice(0, 4)) {
        if (file.size > MAX_FILE) {
          setErr(`“${file.name}” is too large (max 25 MB).`)
          continue
        }
        if (next.length >= 4) break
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

  const post = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() && !image && files.length === 0) return
    act('post.add', { text, image, cat, files })
    setText('')
    setImage('')
    setFiles([])
    setErr('')
  }

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...board.posts]
      .filter((p) => {
        // Pinned posts stay in All / งาน / เล่น and also show in the pinned tab.
        if (tab === 'pinned') return p.pinned
        if (tab !== 'all' && (p.cat || 'fun') !== tab) return false
        return (
          !needle ||
          p.text.toLowerCase().includes(needle) ||
          p.author.toLowerCase().includes(needle) ||
          p.comments.some(
            (c) => c.text.toLowerCase().includes(needle) || c.author.toLowerCase().includes(needle),
          )
        )
      })
      // Newest post always first.
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [board.posts, q, tab])

  const count = (c: 'all' | 'pinned' | PostCat) => {
    if (c === 'all') return board.posts.length
    if (c === 'pinned') return board.posts.filter((p) => p.pinned).length
    return board.posts.filter((p) => (p.cat || 'fun') === c).length
  }

  return (
    <div>
      <SectionHead title="💬 Community" sub="An open space for the team. Newest posts come first. Admin and Advisors can pin.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search posts…" />
      </SectionHead>

      {isAdmin && approvals.length > 0 ? (
        <section className="card approvals-box">
          <div className="card-head">
            <h3>🛡 คำขออนุมัติจากที่ปรึกษา</h3>
            <small>เฉพาะ Admin อนุมัติได้</small>
          </div>
          {approvals.map((r) => {
            const post = board.posts.find((p) => p.id === r.postId)
            if (!post) return null
            return (
              <div key={r.id} className="approval-row">
                <div className="grow">
                  <strong>
                    {r.byName} ขอ{r.action === 'delete' ? 'ลบ' : 'แก้ไข'}โพสต์ของ {post.author}
                  </strong>
                  <small className="muted">
                    {r.action === 'delete'
                      ? `“${post.text.slice(0, 90)}”`
                      : `ข้อความใหม่: “${(r.text || '').slice(0, 120)}”`}
                  </small>
                </div>
                <button type="button" className="btn small primary" onClick={() => act('approval.decide', { id: r.id, ok: true })}>
                  อนุมัติ
                </button>
                <button type="button" className="btn small" onClick={() => act('approval.decide', { id: r.id, ok: false })}>
                  ปฏิเสธ
                </button>
              </div>
            )
          })}
        </section>
      ) : null}

      {role === 'advisor' && approvals.some((r) => r.byId === userId) ? (
        <section className="card approvals-box">
          <div className="card-head">
            <h3>⏳ คำขออนุมัติของฉัน</h3>
            <small>รอ Admin อนุมัติ</small>
          </div>
          {approvals
            .filter((r) => r.byId === userId)
            .map((r) => {
              const post = board.posts.find((p) => p.id === r.postId)
              return (
                <div key={r.id} className="approval-row">
                  <div className="grow">
                    <strong>ขอ{r.action === 'delete' ? 'ลบ' : 'แก้ไข'}โพสต์ของ {post?.author || '?'}</strong>
                  </div>
                  <button type="button" className="btn small" onClick={() => act('approval.cancel', { id: r.id })}>
                    ยกเลิกคำขอ
                  </button>
                </div>
              )
            })}
        </section>
      ) : null}

      <form className="card composer" onSubmit={post}>
        <div className="row-inline">
          <Avatar name={me} size={34} src={avOf(ctx, me, ctx.userId)} />
          <strong>{me}</strong>
          <small>sharing with the team</small>
        </div>

        <div className="cat-pick" role="group" aria-label="Post type">
          {(['fun', 'work'] as PostCat[]).map((c) => (
            <button
              key={c}
              type="button"
              className={`cat-btn ${cat === c ? 'on' : ''}`}
              onClick={() => setCat(c)}
            >
              {POST_CATS[c]}
            </button>
          ))}
          <small className="muted">เลือกประเภทโพสต์ก่อนกด POST</small>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="What's on your mind?"
          maxLength={1200}
          aria-label="New post"
        />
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
                <button
                  type="button"
                  className="icon-btn"
                  title="Remove file"
                  onClick={() => setFiles(files.filter((x) => x.url !== f.url))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="form-foot">
          <label className="btn file-btn">
            🖼 PHOTO / GIF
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
          <label className="btn file-btn">
            📎 FILE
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
          {files.length > 0 || image ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setImage('')
                setFiles([])
              }}
            >
              CLEAR
            </button>
          ) : null}
          {busy ? <small className="muted">Uploading…</small> : null}
          {err ? <small className="err">{err}</small> : null}
          <button type="submit" className="btn primary" disabled={busy || (!text.trim() && !image && files.length === 0)}>
            POST
          </button>
        </div>
        <div className="row-inline gif-row">
          <input
            value={gifUrl}
            onChange={(e) => setGifUrl(e.target.value)}
            placeholder="🔗 วางลิงก์ GIF (https://…) แล้วกด ADD GIF"
            aria-label="GIF link"
          />
          <button type="button" className="btn small" onClick={addGifUrl} disabled={!gifUrl.trim()}>
            ADD GIF
          </button>
        </div>
      </form>

      <div className="folder-tabs">
        <button type="button" className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>
          ✨ ALL ({count('all')})
        </button>
        <button type="button" className={`pin-tab ${tab === 'pinned' ? 'on' : ''}`} onClick={() => setTab('pinned')}>
          <Emo k="pin" /> ปักหมุด ({count('pinned')})
        </button>
        <button type="button" className={tab === 'fun' ? 'on' : ''} onClick={() => setTab('fun')}>
          {POST_CATS.fun} ({count('fun')})
        </button>
        <button type="button" className={tab === 'work' ? 'on' : ''} onClick={() => setTab('work')}>
          {POST_CATS.work} ({count('work')})
        </button>
      </div>

      {list.length === 0 ? (
        <Empty
          icon={q ? '🔍' : tab === 'pinned' ? '📌' : '🫧'}
          title={
            q
              ? 'No posts match your search'
              : tab === 'pinned'
                ? 'No pinned posts'
                : 'No posts yet'
          }
          text={
            q
              ? 'Try another word.'
              : tab === 'pinned'
                ? 'Admin and Advisors can pin a post. Pinned posts also stay in All, งาน and เล่น.'
                : 'Be the first to say something.'
          }
        />
      ) : (
        <div className="stack">
          {list.map((p) => (
            <PostCard key={p.id} p={p} ctx={ctx} me={me} openProfile={openProfile} />
          ))}
        </div>
      )}
    </div>
  )
}

function PostCard({
  p,
  ctx,
  me,
  openProfile,
}: {
  p: Post
  ctx: Ctx
  me: string
  openProfile: (name: string) => void
}) {
  const { act, userId, role, board } = ctx
  const mine = isMine(p, me, userId)
  const isAdmin = role === 'admin'
  const isAdvisor = role === 'advisor'
  const staff = isAdmin || isAdvisor
  const canEditDirect = mine || isAdmin
  const pending = (board.approvals || []).filter((r) => r && r.postId === p.id)
  const pendingMine = pending.some((r) => r.byId === userId)
  const cat = p.cat || 'fun'
  const [comment, setComment] = useState('')
  const [replyTo, setReplyTo] = useState<{ id: string; author: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(p.text)
  const [draftCat, setDraftCat] = useState<PostCat>(cat)
  const [showAll, setShowAll] = useState(false)
  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({})
  const [commentImage, setCommentImage] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [commentErr, setCommentErr] = useState('')
  const [showGif, setShowGif] = useState(false)
  const [gifInput, setGifInput] = useState('')
  const [openComments, setOpenComments] = useState(false)

  const liked = p.likes.includes(me)
  const mineComment = (c: { author: string; authorId?: string }) =>
    (Boolean(c.authorId) && c.authorId === userId) || c.author === me
  const top = p.comments.filter((c) => !c.parent)
  const shown = showAll ? top : top.slice(0, 3)
  const repliesOf = (id: string) => p.comments.filter((c) => c.parent === id)
  const hidden = showAll
    ? 0
    : top.slice(3).reduce((n, c) => n + 1 + repliesOf(c.id).length, 0)
  const toggleReplies = (id: string) =>
    setOpenReplies((v) => ({ ...v, [id]: !v[id] }))

  const pickCommentImage = async (file?: File) => {
    if (!file) return
    if (file.size > 25 * 1024 * 1024) {
      setCommentErr('Image is too large (max 25 MB).')
      return
    }
    setCommentBusy(true)
    setCommentErr('')
    try {
      const r = await ctx.upload(file)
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

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (!comment.trim() && !commentImage) return
    act('post.comment', { id: p.id, text: comment, parent: replyTo?.id || '', image: commentImage })
    setComment('')
    setCommentImage('')
    setCommentErr('')
    setReplyTo(null)
  }

  return (
    <article className={`card post-card cat-${cat} ${p.pinned ? 'pinned' : ''}`}>
      <div className="post-head">
        <button type="button" className="avatar-btn" onClick={() => openProfile(p.author)} title={`View ${p.author}'s profile`}>
          <Avatar name={p.author} size={36} src={avOf(ctx, p.author, p.authorId)} />
        </button>
        <div className="grow">
          <div className="row-inline">
            <button type="button" className="name-btn" onClick={() => openProfile(p.author)}>
              <strong>{p.author}</strong>
            </button>
            <small title={fullTime(p.createdAt)}>{relTime(p.createdAt)}</small>
            {p.editedAt ? <small className="muted">· edited</small> : null}
            <span className={`tag cat ${cat}`}>{POST_CATS[cat]}</span>
            {p.pinned ? <span className="tag pin">
                <Emo k="pin" /> PINNED
              </span> : null}
          </div>
        </div>
        {staff ? (
          <button
            type="button"
            className={`icon-btn pin-btn ${p.pinned ? 'on' : ''}`}
            title={p.pinned ? 'Unpin post (Admin / Advisor)' : 'Pin post (Admin / Advisor)'}
            aria-label={p.pinned ? 'Unpin post' : 'Pin post'}
            aria-pressed={p.pinned}
            onClick={() => act('post.update', { id: p.id, pinned: !p.pinned })}
          >
            <Emo k="pin" />
          </button>
        ) : null}
      </div>

      {pendingMine ? (
        <p className="muted owner-note">⏳ ส่งคำขอ{
          pending.find((r) => r.byId === userId)?.action === 'delete' ? 'ลบ' : 'แก้ไข'
        }โพสต์นี้แล้ว — รอ Admin อนุมัติ</p>
      ) : null}

      {editing ? (
        <form
          className="inline-edit"
          onSubmit={(e) => {
            e.preventDefault()
            if (!draft.trim() && !p.image) return
            if (canEditDirect) act('post.update', { id: p.id, text: draft, cat: draftCat })
            else if (isAdvisor) act('approval.request', { id: p.id, action: 'edit', text: draft })
            setEditing(false)
          }}
        >
          <div className="cat-pick">
            {(['fun', 'work'] as PostCat[]).map((c) => (
              <button key={c} type="button" className={`cat-btn ${draftCat === c ? 'on' : ''}`} onClick={() => setDraftCat(c)}>
                {POST_CATS[c]}
              </button>
            ))}
          </div>
          <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1200} />
          {!canEditDirect && isAdvisor ? (
            <small className="muted">🔒 กด SAVE แล้วจะส่งคำขอให้ Admin อนุมัติก่อน</small>
          ) : null}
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
        p.text && <ExpandableText text={p.text} className="post-text" max={280} />
      )}

      {p.image ? <ZoomImage src={p.image} className="post-img" alt="Post image" /> : null}

      {p.files && p.files.length > 0 ? (
        <ul className="attach-list">
          {p.files.map((f) => (
            <li key={f.url}>
              <a href={f.url} target="_blank" rel="noreferrer" download={f.name}>
                📎 {f.name}
              </a>
              <small>{fmtSize(f.size)}</small>
            </li>
          ))}
        </ul>
      ) : null}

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
          <Emo k="chat" /> {p.comments.length > 0 ? p.comments.length : ''}
        </button>
        <span className="spacer" />
        {canEditDirect ? (
          <>
            {!mine ? <span className="tag role-edit">🛡 ADMIN</span> : null}
            <button type="button" className="icon-btn" onClick={() => { setDraft(p.text); setDraftCat(cat); setEditing((v) => !v) }} title="Edit">
              ✎
            </button>
            <button type="button" className="icon-btn" onClick={() => act('post.archive', { id: p.id })} title="Archive">
              🗄
            </button>
            <button
              type="button"
              className="icon-btn danger"
              title="Delete"
              onClick={async () => {
                const ok = await askConfirm('ลบโพสต์นี้? ลบแล้วกู้คืนไม่ได้')
                if (ok) act('post.delete', { id: p.id })
              }}
            >
              🗑
            </button>
          </>
        ) : staff && !pendingMine ? (
          <>
            <button
              type="button"
              className="icon-btn"
              title="ขออนุมัติแก้ไขโพสต์นี้"
              onClick={() => { setDraft(p.text); setDraftCat(cat); setEditing(true) }}
            >
              ✎
            </button>
            <button
              type="button"
              className="icon-btn danger"
              title="ขออนุมัติลบโพสต์นี้"
              onClick={async () => {
                const ok = await askConfirm(`ส่งคำขอลบโพสต์ของ ${p.author} ให้ Admin อนุมัติ?`, {
                  title: 'ขออนุมัติลบ?',
                  ok: 'ส่งคำขอ',
                })
                if (ok) act('approval.request', { id: p.id, action: 'delete' })
              }}
            >
              🗑
            </button>
            <small className="muted owner-note">🔒 แก้/ลบโพสต์ผู้อื่นต้องให้ Admin อนุมัติ</small>
          </>
        ) : (
          <small className="muted owner-note">🔒 แก้ได้เฉพาะเจ้าของโพสต์</small>
        )}
      </div>

      {p.comments.length > 0 && (
        <div className="comments">
          <button
            type="button"
            className={`comments-toggle ${openComments ? 'on' : ''}`}
            aria-expanded={openComments}
            onClick={() => setOpenComments((v) => !v)}
          >
            {openComments ? '▲ ซ่อนความคิดเห็น' : `💬 ดูความคิดเห็น (${p.comments.length})`}
          </button>
          {openComments && top.length > 0 ? (
          <>
          <ul>
            {shown.map((c) => (
              <li key={c.id} id={'cm-' + c.id} className="c-item">
                <Avatar name={c.author} size={22} src={avOf(ctx, c.author, c.authorId)} />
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
                        if (ok) act('post.comment.delete', { id: p.id, commentId: c.id })
                      }}
                    >
                      🗑
                    </button>
                  ) : null}
                  {repliesOf(c.id).length > 0 ? (
                    <button type="button" className="reply-btn reply-toggle" onClick={() => toggleReplies(c.id)}>
                      {openReplies[c.id]
                        ? `ซ่อนการตอบกลับ (${repliesOf(c.id).length})`
                        : `ดูการตอบกลับ (${repliesOf(c.id).length})`}
                    </button>
                  ) : null}
                  {openReplies[c.id]
                    ? repliesOf(c.id).map((r) => (
                        <div key={r.id} id={'cm-' + r.id} className="reply">
                          <Avatar name={r.author} size={18} src={avOf(ctx, r.author, r.authorId)} />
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
                                  if (ok) act('post.comment.delete', { id: p.id, commentId: r.id })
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
        </div>
      )}

      <form className="comment-form" onSubmit={send}>
        <Avatar name={me} size={22} src={avOf(ctx, me, ctx.userId)} />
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
          id={'c-' + p.id}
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
    </article>
  )
}
