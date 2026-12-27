import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, Emo, Empty, PALETTE, SectionHead, useMinuteTick } from '../ui'
import { ZoomImage } from '../ImageBox'
import { ExpandableText, RichText } from '../RichText'
import { isMine, isTestBot, noOf, POST_CATS, presenceText, profileOf, relTime, statusModeOf, TEST_BOT_ROLE, userIdOf, userNo, type Post, type StatusMode } from '../types'

function useProfileData(ctx: Ctx, name: string) {
  const { board } = ctx
  const uid = userIdOf(ctx, name)
  const profile = profileOf(board, name, uid)
  const self = name === ctx.me
  const showPosts = self || !profile || profile.privacy?.showPosts !== false
  const posts = useMemo(
    () =>
      board.posts
        .filter((p) => (p.authorId && uid ? p.authorId === uid : p.author === name))
        .sort((a, b) => b.createdAt - a.createdAt),
    [board.posts, name, uid],
  )
  // Homework this person pressed "ทำแล้ว" on (new per-user list, or old doneBy name).
  const doneHomework = useMemo(() => {
    return board.homework
      .filter((h) => {
        const list = h.completedBy || []
        if (uid && list.includes(uid)) return true
        if (list.includes(name)) return true
        return list.length === 0 && Boolean(h.done && h.doneBy === name)
      })
      .map((h) => {
        const key = uid && (h.completedBy || []).includes(uid) ? uid : name
        const at = h.completedAt?.[key] || h.updatedAt || h.createdAt
        return { h, at }
      })
      .sort((a, b) => b.at - a.at)
  }, [board.homework, uid, name])
  const stats = useMemo(() => {
    let comments = 0
    const mine = (x: { author?: string; authorId?: string }) =>
      x.authorId && uid ? x.authorId === uid : x.author === name
    for (const p of board.posts) for (const c of p.comments) if (mine(c)) comments++
    for (const a of board.announcements) for (const c of a.comments || []) if (mine(c)) comments++
    return {
      posts: posts.length,
      done: doneHomework.length,
      homework: board.homework.filter(mine).length,
      files: board.files.filter(mine).length,
      comments,
    }
  }, [board, name, uid, posts.length, doneHomework.length])
  return { profile, self, showPosts, posts, stats, uid, doneHomework }
}

function ProfileHeader({ ctx, name }: { ctx: Ctx; name: string }) {
  const { profile, self, stats, uid } = useProfileData(ctx, name)
  // The server keeps one presence entry per name, which can belong to another
  // device of the same person with a different user id. Treat the same name
  // as online too, so the page never shows "Offline" while the app is live.
  const nameKey = name.trim().toLowerCase()
  const online = ctx.members.some(
    (m) => (uid ? m.id === uid : m.name === name) || (!!nameKey && m.name.trim().toLowerCase() === nameKey),
  )
  useMinuteTick()
  const status = presenceText(ctx.board, name, uid, online)
  const no = userNo(noOf(ctx, name, uid))
  const linkOwner = Boolean(ctx.board.ownerId && uid && ctx.board.ownerId === uid)
  return (
    <div className="profile-head">
      <div className="profile-ava-wrap">
        <Avatar name={name} size={92} src={profile?.avatar} />
      </div>
      <div className="grow">
        <h3 className="profile-name">
          {name}
          {self ? <span className="tag you">YOU</span> : null}
          {linkOwner ? <span className="tag owner">OWNER</span> : null}
          {isTestBot(name) ? <span className="tag bot">BOT</span> : null}
          {no ? <span className="tag uid">{no}</span> : null}
        </h3>
        {status || no ? (
          <small className="muted">
            {status}
            {status && no ? ' · ' : ''}
            {no ? `USER ${no}` : ''}
          </small>
        ) : null}
        {isTestBot(name) ? <p className="bot-role">{TEST_BOT_ROLE}</p> : null}
        {profile?.bio ? (
          <p className="profile-bio">
            <RichText text={profile.bio} />
          </p>
        ) : (
          <p className="profile-bio muted">ยังไม่มีคำแนะนำตัว</p>
        )}
        <div className="profile-stats">
          <div><strong>{stats.posts}</strong><small>POSTS</small></div>
          <div><strong>{stats.comments}</strong><small>COMMENTS</small></div>
          <div><strong>{stats.homework}</strong><small>HOMEWORK</small></div>
          <div><strong>{stats.done}</strong><small>ทำแล้ว</small></div>
          <div><strong>{stats.files}</strong><small>FILES</small></div>
        </div>
      </div>
    </div>
  )
}

function DoneHistory({ ctx, name }: { ctx: Ctx; name: string }) {
  const { doneHomework, self } = useProfileData(ctx, name)
  return (
    <section className="card done-history">
      <div className="card-head">
        <h3>✅ งานที่ทำแล้ว {self ? '(ของฉัน)' : ''}</h3>
        <span className="pill done">{doneHomework.length} รายการ</span>
      </div>
      {doneHomework.length === 0 ? (
        <Empty
          icon="📝"
          title="ยังไม่ได้กดทำแล้ว"
          text={`${self ? 'ไปที่หน้าการบ้าน แล้วกดปุ่ม “ทำแล้ว” เพื่อบันทึกไว้ในโปรไฟล์' : `${name} ยังไม่ได้กดทำแล้วในการบ้าน`}`}
        />
      ) : (
        <ul className="done-list">
          {doneHomework.map(({ h, at }) => (
            <li key={h.id}>
              <span className="done-check">✓</span>
              <div className="grow">
                <strong>{h.title}</strong>
                <small>
                  {h.subject ? `${h.subject} · ` : ''}
                  {h.due ? `กำหนดส่ง ${h.due} · ` : ''}
                  ทำแล้ว {relTime(at)}
                </small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PostHistory({ ctx, name }: { ctx: Ctx; name: string }) {
  const { self, showPosts, posts } = useProfileData(ctx, name)
  if (!showPosts) {
    return (
      <div className="card profile-private">
        🔒 {name} ปิดประวัติการโพสต์เป็นส่วนตัว
      </div>
    )
  }
  return (
    <div className="profile-history">
      <h4>📝 Post history {self ? '(visible to others)' : ''}</h4>
      {posts.length === 0 ? (
        <Empty icon="🫧" title="No posts yet" text={`${name} has not posted in the community.`} />
      ) : (
        <div className="profile-posts">
          {posts.map((p) => (
            <ProfilePost key={p.id} p={p} />
          ))}
        </div>
      )}
    </div>
  )
}

function ProfilePost({ p }: { p: Post }) {
  const cat = p.cat || 'fun'
  return (
    <article className={`card profile-post cat-${cat}`}>
      <div className="row-inline">
        <span className={`tag cat ${cat}`}>{POST_CATS[cat]}</span>
        <small className="muted">{relTime(p.createdAt)}</small>
        {p.pinned ? <span className="tag pin">
            <Emo k="pin" />
          </span> : null}
        {p.editedAt ? <small className="muted">· edited</small> : null}
      </div>
      {p.text ? <ExpandableText text={p.text} className="post-text" max={280} /> : null}
      {p.image ? <ZoomImage src={p.image} className="post-img" alt="Post image" /> : null}
    </article>
  )
}

function ProfileEditor({ ctx, name }: { ctx: Ctx; name: string }) {
  const { act, upload, openNameGate } = ctx
  const { profile } = useProfileData(ctx, name)
  const [bio, setBio] = useState(profile?.bio || '')
  const [avatar, setAvatar] = useState(profile?.avatar || '')
  const [color, setColor] = useState(profile?.color || PALETTE[0])
  const [showPosts, setShowPosts] = useState(profile?.privacy?.showPosts !== false)
  const [statusMode, setStatusMode] = useState<StatusMode>(() => statusModeOf(ctx.board, name, ctx.userId))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const pickAvatar = async (file?: File) => {
    if (!file) return
    setBusy(true)
    setMsg('')
    try {
      // Shrink to a small square-friendly size, then save it right away.
      const r = await upload(file, 512)
      setAvatar(r.url)
      act('profile.update', { avatar: r.url })
      setMsg('เปลี่ยนรูปโปรไฟล์แล้ว')
    } catch {
      setMsg('อัปโหลดไม่สำเร็จ ลองใหม่')
    } finally {
      setBusy(false)
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    act('profile.update', { bio, avatar, color, showPosts, statusMode })
    setMsg('บันทึกโปรไฟล์แล้ว')
  }

  return (
    <form className="card profile-edit" onSubmit={save}>
      <h4>✎ Edit profile</h4>
      <div className="row-inline">
        <Avatar name={name} size={56} src={avatar} />
        <label className="btn file-btn">
          {busy ? 'UPLOADING…' : '🖼 CHANGE PHOTO'}
          <input
            type="file"
            accept="image/*"
            className="sr-file"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              pickAvatar(f)
              e.target.value = ''
            }}
          />
        </label>
        {avatar ? (
          <button type="button" className="btn small" onClick={() => setAvatar('')}>
            REMOVE PHOTO
          </button>
        ) : null}
      </div>
      <label>
        <span>ABOUT ME</span>
        <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} placeholder="แนะนำตัวสั้น ๆ เช่น ชั้น ห้อง งานอดิเรก…" />
      </label>
      <div>
        <span className="field-label">AVATAR COLOR</span>
        <div className="color-pick">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              className={color === c ? 'on' : ''}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>
      </div>
      <div className="privacy-box">
        <strong>🔒 Privacy settings · ตั้งค่าความเป็นส่วนตัว</strong>
        <label className="check-row">
          <input type="checkbox" checked={showPosts} onChange={(e) => setShowPosts(e.target.checked)} />
          <span>แสดงประวัติการโพสต์ในโปรไฟล์ของฉัน (ให้คนอื่นดูได้)</span>
        </label>
        <small className="muted">ถ้าปิด คนอื่นจะไม่เห็นประวัติโพสต์ของคุณ</small>
      </div>
      <div className="privacy-box">
        <strong>🟢 การแสดงสถานะ · Status display</strong>
        <label className="check-row">
          <input
            type="radio"
            name="status-mode"
            checked={statusMode === 'online'}
            onChange={() => setStatusMode('online')}
          />
          <span>มีออนไลน์ — แสดงออนไลน์ และตอนออฟไลน์จะขึ้นว่าใช้งานล่าสุดเมื่อไหร่ตามปกติ</span>
        </label>
        <label className="check-row">
          <input
            type="radio"
            name="status-mode"
            checked={statusMode === 'dnd'}
            onChange={() => setStatusMode('dnd')}
          />
          <span>ห้ามรบกวน — ขึ้นว่า “🔴 ห้ามรบกวน” แทนทั้งออนไลน์และออฟไลน์</span>
        </label>
        <label className="check-row">
          <input
            type="radio"
            name="status-mode"
            checked={statusMode === 'hidden'}
            onChange={() => setStatusMode('hidden')}
          />
          <span>ไม่แสดง — ไม่ขึ้นสถานะอะไรเลย</span>
        </label>
        <small className="muted">ใช้กับหน้าโปรไฟล์ แชท และหน้า Members · กด SAVE PROFILE เพื่อบันทึก</small>
      </div>
      <div className="form-foot">
        <button type="button" className="btn" onClick={openNameGate}>
          ✏ เปลี่ยนชื่อที่แสดง
        </button>
        <span className="spacer" />
        {msg ? <small className="muted">{msg}</small> : null}
        <button type="submit" className="btn primary">
          SAVE PROFILE
        </button>
      </div>
    </form>
  )
}

/** Full page for your own profile. */
export function ProfilePage({ ctx }: { ctx: Ctx }) {
  const name = ctx.me
  return (
    <div>
      <SectionHead title="👤 My Profile" sub="Your photo, bio and privacy. Other members only see the posts you allow." />
      <section className="card profile-card">
        <ProfileHeader ctx={ctx} name={name} />
      </section>
      <DoneHistory ctx={ctx} name={name} />
      <ProfileEditor ctx={ctx} name={name} />
      <PostHistory ctx={ctx} name={name} />
    </div>
  )
}

/** Popup view for someone else's (or your own) profile. */
export function ProfileModal({ ctx, name, onClose }: { ctx: Ctx; name: string; onClose: () => void }) {
  const { self } = useProfileData(ctx, name)
  return (
    <div className="modal profile-modal" role="dialog" aria-modal="true" aria-label={`${name} profile`} onClick={onClose}>
      <div className="modal-card profile-modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn profile-close" onClick={onClose} title="Close" aria-label="Close profile">
          ✕
        </button>
        <section className="profile-card">
          <ProfileHeader ctx={ctx} name={name} />
        </section>
        <DoneHistory ctx={ctx} name={name} />
        {self ? <ProfileEditor ctx={ctx} name={name} /> : null}
        <PostHistory ctx={ctx} name={name} />
      </div>
    </div>
  )
}
