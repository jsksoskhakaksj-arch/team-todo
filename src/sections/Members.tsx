import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, SectionHead } from '../ui'
import { isTestBot, noOf, profileOf, relTime, TEST_BOT_ROLE, userIdOf, userNo } from '../types'

interface Person {
  name: string
  online: boolean
  done: number
  open: number
  posts: number
  announcements: number
  lastAt: number
  lastWhat: string
}

export function Members({ ctx }: { ctx: Ctx }) {
  const { board, members, me, openProfile } = ctx
  const [q, setQ] = useState('')

  const people = useMemo<Person[]>(() => {
    const map = new Map<string, Person>()
    const get = (name: string, _uid?: string) => {
      let p = map.get(name)
      if (!p) {
        p = { name, online: false, done: 0, open: 0, posts: 0, announcements: 0, lastAt: 0, lastWhat: '' }
        map.set(name, p)
      }
      return p
    }
    // Show every member who ever joined this board, not only people who posted.
    const nameById = new Map<string, string>()
    for (const bm of board.members || []) {
      get(bm.name, bm.id)
      nameById.set(bm.id, bm.name)
    }
    for (const pr of Object.values(board.profiles || {})) {
      get(pr.name, pr.userId)
      if (pr.userId) nameById.set(pr.userId, pr.name)
    }
    for (const m of members) {
      get(m.name, m.id).online = true
      nameById.set(m.id, m.name)
    }
    get(me, ctx.userId)
    nameById.set(ctx.userId, me)
    const touch = (name: string, at: number, what: string) => {
      const p = get(name)
      if (at > p.lastAt) {
        p.lastAt = at
        p.lastWhat = what
      }
    }
    for (const h of board.homework) {
      const p = get(h.author, h.authorId)
      const completed = h.completedBy || []
      if (!h.done && completed.length === 0) p.open++
      touch(h.author, h.createdAt, `added homework “${h.title}”`)
      for (const key of completed) {
        const name = key === ctx.userId ? me : nameById.get(key) || key
        get(name, key === me ? ctx.userId : key).done++
        touch(name, h.completedAt?.[key] || h.updatedAt || h.createdAt, `ทำแล้ว: “${h.title}”`)
      }
      // Old records kept one name in doneBy.
      if (completed.length === 0 && h.done && h.doneBy) {
        get(h.doneBy).done++
        touch(h.doneBy, h.updatedAt || h.createdAt, `ทำแล้ว: “${h.title}”`)
      }
    }
    for (const p of board.posts) {
      get(p.author).posts++
      touch(p.author, p.createdAt, 'posted in the community')
      for (const c of p.comments) touch(c.author, c.createdAt, 'commented on a post')
    }
    for (const a of board.announcements) {
      get(a.author).announcements++
      touch(a.author, a.createdAt, `announced “${a.title}”`)
      for (const c of a.comments) touch(c.author, c.createdAt, 'commented on an announcement')
    }
    for (const f of board.files) touch(f.author, f.createdAt, `shared ${f.name}`)
    for (const e of board.events) touch(e.author, e.createdAt, `added event “${e.title}”`)
    return [...map.values()].sort((a, b) => Number(b.online) - Number(a.online) || b.lastAt - a.lastAt)
  }, [board, members, me, ctx.userId])

  const shown = people.filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div>
      <SectionHead title="👥 Members" sub="Everyone who has joined this board, including people who have not posted yet. Tap a card to open their profile.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Find a member…" />
      </SectionHead>

      <div className="member-grid">
        {shown.map((p) => {
          const personId = userIdOf(ctx, p.name)
          const no = userNo(noOf(ctx, p.name, personId))
          const linkOwner = Boolean(board.ownerId && personId && board.ownerId === personId)
          return (
          <article
            key={p.name}
            className={`card member-card clickable ${p.online ? 'online' : ''}`}
            onClick={() => openProfile(p.name)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') openProfile(p.name)
            }}
            title={`View ${p.name}'s profile`}
          >
            <div className="member-top">
              <Avatar name={p.name} size={54} src={profileOf(board, p.name, userIdOf(ctx, p.name))?.avatar} />
              <div className="grow">
                <h3>
                  {p.name}
                  {p.name === me ? <span className="tag you">YOU</span> : null}
                  {linkOwner ? <span className="tag owner">OWNER</span> : null}
                  {isTestBot(p.name) ? <span className="tag bot">BOT</span> : null}
                  {no ? <span className="tag uid">{no}</span> : null}
                </h3>
                <small>{p.online ? '🟢 Online now' : '⚪ Offline'}</small>
                {isTestBot(p.name) && !profileOf(board, p.name, userIdOf(ctx, p.name))?.bio ? (
                  <p className="bot-role">{TEST_BOT_ROLE}</p>
                ) : null}
                {profileOf(board, p.name, userIdOf(ctx, p.name))?.bio ? (
                  <p className="member-bio">{profileOf(board, p.name, userIdOf(ctx, p.name))!.bio}</p>
                ) : null}
              </div>
            </div>
            <div className="member-stats">
              <div>
                <strong>{p.open}</strong>
                <small>OPEN</small>
              </div>
              <div>
                <strong>{p.done}</strong>
                <small>DONE</small>
              </div>
              <div>
                <strong>{p.posts}</strong>
                <small>POSTS</small>
              </div>
              <div>
                <strong>{p.announcements}</strong>
                <small>NEWS</small>
              </div>
            </div>
            <p className="member-last">
              {p.lastAt ? (
                <>
                  <small>{relTime(p.lastAt)}</small> · {p.lastWhat}
                </>
              ) : (
                'No activity yet'
              )}
            </p>
            <span className="view-profile-hint">👤 ดูโปรไฟล์ →</span>
          </article>
          )
        })}
      </div>
    </div>
  )
}
