import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, SectionHead, useMinuteTick } from '../ui'
import { askConfirm } from '../confirm'
import { RoleStar } from '../RoleStar'
import { hasRoleStar, idLinkOf, isTestBot, nameOfId, noOf, presenceText, profileOf, relTime, roleOf, statusModeOf, TEST_BOT_ROLE, userIdOf, userNo } from '../types'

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
  const { board, members, me, openProfile, act, role: myRole } = ctx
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
        // Completed-by stores a user id. Never show the raw id as a name.
        const profName = key === ctx.userId ? me : currentName.get(key) || nameOfId(board, key, members)
        if (!profName) continue
        const done = personFor(profName, key === ctx.userId ? ctx.userId : key)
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

  // Only anonymous link visitors (GUEST) are hidden. Everyone who picked a
  // name stays on the list, even before they post or edit their profile, so a
  // new member does not disappear from other devices when they go offline.
  const visible = people.filter((p) => {
    if (p.id && (p.id === ctx.userId || p.id === board.ownerId)) return true
    if (p.online) return true
    if (!p.name || !p.name.trim() || p.name === 'GUEST') return false
    return true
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
          // Online only when this user id (or this name with no id) is connected.
          // A linked alternate id is a separate device, so it does not make
          // this card online; offline cards show the last seen time.
          const onlineNow = p.online
          const status = presenceText(board, p.name, personId || undefined, onlineNow)
          const showOnline = onlineNow && mode === 'online'
          const role = roleOf(board, personId)
          const star = Boolean(personId) && hasRoleStar(board, personId, p.name)
          const staff = myRole === 'admin' || myRole === 'advisor'
          const canManage = staff && Boolean(personId) && role !== 'admin' && personId !== ctx.userId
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
                  {no ? <span className={`tag uid ${role === 'admin' ? 'gold' : role === 'advisor' ? 'gray' : ''}`}>{no}</span> : null}
                  {star ? <RoleStar role={role} /> : null}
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
            {canManage ? (
              <div className="member-manage" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => act('member.role', { id: personId, role: role === 'advisor' ? 'member' : 'advisor' })}
                >
                  {role === 'advisor' ? 'ถอดที่ปรึกษา' : '⭐ ตั้งเป็นที่ปรึกษา'}
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={async () => {
                    const ok = await askConfirm(`ลบ ${p.name} ออกจากบอร์ด?`, { title: 'ลบสมาชิก?', ok: 'ลบสมาชิก' })
                    if (ok) act('member.remove', { id: personId })
                  }}
                >
                  ลบสมาชิก
                </button>
              </div>
            ) : null}
          </article>
          )
        })}
      </div>
    </div>
  )
}
