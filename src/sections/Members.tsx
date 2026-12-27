import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, SectionHead, useMinuteTick } from '../ui'
import { idLinkOf, isTestBot, nameOfId, noOf, presenceText, profileOf, relTime, statusModeOf, TEST_BOT_ROLE, userIdOf, userNo } from '../types'

interface Person {
  id: string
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
  useMinuteTick()

  const people = useMemo<Person[]>(() => {
    const byId = new Map<string, Person>()
    const byName = new Map<string, Person>()
    const nameToId = new Map<string, string>()
    // board.members holds the current name the server saved on the last join,
    // so old names on posts and profiles still land on one person card.
    const currentName = new Map<string, string>()

    for (const bm of board.members || []) {
      if (!bm || !bm.id) continue
      currentName.set(bm.id, bm.name)
      nameToId.set(bm.name, bm.id)
    }
    for (const m of members) {
      currentName.set(m.id, m.name)
      nameToId.set(m.name, m.id)
    }
    for (const pr of Object.values(board.profiles || {})) {
      if (!pr.userId) continue
      if (!currentName.has(pr.userId)) currentName.set(pr.userId, pr.name)
      if (!nameToId.has(pr.name)) nameToId.set(pr.name, pr.userId)
    }
    currentName.set(ctx.userId, me)
    nameToId.set(me, ctx.userId)

    const idForName = (name: string) => {
      if (!name) return ''
      const hit = nameToId.get(name)
      if (hit) return hit
      const id = userIdOf(ctx, name)
      if (id) nameToId.set(name, id)
      return id
    }

    const newPerson = (id: string, name: string): Person => ({
      id,
      name,
      online: false,
      done: 0,
      open: 0,
      posts: 0,
      announcements: 0,
      lastAt: 0,
      lastWhat: '',
    })

    const personFor = (name: string, userId?: string): Person => {
      const id = userId || idForName(name)
      if (id) {
        let p = byId.get(id)
        if (!p) {
          p = newPerson(id, currentName.get(id) || name)
          byId.set(id, p)
        }
        return p
      }
      let p = byName.get(name)
      if (!p) {
        p = newPerson('', name)
        byName.set(name, p)
      }
      return p
    }

    // Everyone who has joined this board, not only people who posted.
    for (const bm of board.members || []) if (bm && bm.id) personFor(bm.name, bm.id)
    for (const pr of Object.values(board.profiles || {})) {
      if (pr.userId && !byId.has(pr.userId)) personFor(pr.name, pr.userId)
    }
    for (const m of members) personFor(m.name, m.id).online = true
    personFor(me, ctx.userId)

    const touch = (p: Person, at: number, what: string) => {
      if (at > p.lastAt) {
        p.lastAt = at
        p.lastWhat = what
      }
    }
    for (const h of board.homework) {
      const p = personFor(h.author, h.authorId)
      const completed = h.completedBy || []
      if (!h.done && completed.length === 0) p.open++
      touch(p, h.createdAt, `added homework “${h.title}”`)
      for (const key of completed) {
        const who = key === ctx.userId ? me : currentName.get(key) || key
        const done = personFor(who, key === ctx.userId ? ctx.userId : key)
        done.done++
        touch(done, h.completedAt?.[key] || h.updatedAt || h.createdAt, `ทำแล้ว: “${h.title}”`)
      }
      // Old records kept one name in doneBy.
      if (completed.length === 0 && h.done && h.doneBy) {
        const done = personFor(h.doneBy)
        done.done++
        touch(done, h.updatedAt || h.createdAt, `ทำแล้ว: “${h.title}”`)
      }
    }
    for (const p of board.posts) {
      const who = personFor(p.author, p.authorId)
      who.posts++
      touch(who, p.createdAt, 'posted in the community')
      for (const c of p.comments) touch(personFor(c.author, c.authorId), c.createdAt, 'commented on a post')
    }
    for (const a of board.announcements) {
      const who = personFor(a.author, a.authorId)
      who.announcements++
      touch(who, a.createdAt, `announced “${a.title}”`)
      for (const c of a.comments) touch(personFor(c.author, c.authorId), c.createdAt, 'commented on an announcement')
    }
    for (const f of board.files) touch(personFor(f.author, f.authorId), f.createdAt, `shared ${f.name}`)
    for (const e of board.events) touch(personFor(e.author), e.createdAt, `added event “${e.title}”`)
    for (const c of board.chat || []) touch(personFor(c.author, c.authorId), c.createdAt, 'sent a chat message')
    return [...byId.values(), ...byName.values()].sort(
      (a, b) => Number(b.online) - Number(a.online) || b.lastAt - a.lastAt,
    )
  }, [board, members, me, ctx])

  // A phone or browser that opens a link creates an anonymous account even
  // when the person leaves without a name or activity. Keep the list to real
  // members: you, the owner, people online, and people with a profile or history.
  const visible = people.filter((p) => {
    if (p.id && (p.id === ctx.userId || p.id === board.ownerId)) return true
    if (p.online) return true
    if (p.name === 'GUEST') return false
    const prof = profileOf(board, p.name, p.id || undefined)
    const hasProfile = Boolean(prof && (prof.bio || prof.avatar))
    const hasActivity = p.lastAt > 0 || p.posts > 0 || p.announcements > 0 || p.done > 0 || p.open > 0
    return hasProfile || hasActivity
  })

  const shown = visible.filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div>
      <SectionHead title="👥 Members" sub="Everyone who has joined this board, including people who have not posted yet. Tap a card to open their profile.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Find a member…" />
      </SectionHead>

      <div className="member-grid">
        {shown.map((p) => {
          const personId = p.id || userIdOf(ctx, p.name)
          const no = userNo(noOf(ctx, p.name, personId))
          const prof = profileOf(board, p.name, personId)
          const linkOwner = Boolean(board.ownerId && personId && board.ownerId === personId)
          const isMe = p.id ? p.id === ctx.userId : p.name === me
          const mode = statusModeOf(board, p.name, personId || undefined)
          const idLink = idLinkOf(board, personId)
          const altId = idLink?.otherId || ''
          const altName = altId ? nameOfId(board, altId, members) : ''
          const altOnline = !!altId && members.some((m) => m.id === altId)
          const onlineNow = p.online || altOnline
          const status = presenceText(board, p.name, personId || undefined, onlineNow)
          const showOnline = onlineNow && mode === 'online'
          return (
          <article
            key={p.id || `name:${p.name}`}
            className={`card member-card clickable ${showOnline ? 'online' : ''}`}
            onClick={() => openProfile(p.name)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') openProfile(p.name)
            }}
            title={`View ${p.name}'s profile`}
          >
            <div className="member-top">
              <Avatar name={p.name} size={54} src={prof?.avatar} />
              <div className="grow">
                <h3>
                  {p.name}
                  {isMe ? <span className="tag you">YOU</span> : null}
                  {linkOwner ? <span className="tag owner">OWNER</span> : null}
                  {isTestBot(p.name) ? <span className="tag bot">BOT</span> : null}
                  {no ? <span className="tag uid">{no}</span> : null}
                </h3>
                {status ? <small>{status}</small> : null}
                {idLink ? (
                  <small className="idlink-line">
                    🔗 ไอดีเดียวกันกับ{' '}
                    {altName ? (
                      <button
                        type="button"
                        className="link-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          openProfile(altName)
                        }}
                      >
                        {altName}
                      </button>
                    ) : (
                      <strong>?</strong>
                    )}{' '}
                    <span className="tag altid">{idLink.otherIsAlt ? 'ไอดีรอง' : 'ไอดีหลัก'}</span>
                  </small>
                ) : null}
                {isTestBot(p.name) && !prof?.bio ? (
                  <p className="bot-role">{TEST_BOT_ROLE}</p>
                ) : null}
                {prof?.bio ? (
                  <p className="member-bio">{prof.bio}</p>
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
