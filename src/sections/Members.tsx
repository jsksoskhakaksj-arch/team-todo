import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, SectionHead } from '../ui'
import { relTime } from '../types'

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
  const { board, members, me } = ctx
  const [q, setQ] = useState('')

  const people = useMemo<Person[]>(() => {
    const map = new Map<string, Person>()
    const get = (name: string) => {
      let p = map.get(name)
      if (!p) {
        p = { name, online: false, done: 0, open: 0, posts: 0, announcements: 0, lastAt: 0, lastWhat: '' }
        map.set(name, p)
      }
      return p
    }
    for (const m of members) get(m.name).online = true
    get(me)
    const touch = (name: string, at: number, what: string) => {
      const p = get(name)
      if (at > p.lastAt) {
        p.lastAt = at
        p.lastWhat = what
      }
    }
    for (const h of board.homework) {
      const p = get(h.author)
      if (h.done) p.done++
      else p.open++
      touch(h.author, h.createdAt, `added homework “${h.title}”`)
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
  }, [board, members, me])

  const shown = people.filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div>
      <SectionHead title="👥 Members" sub="Everyone on this board has the same rights. Say hi to your team.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Find a member…" />
      </SectionHead>

      <div className="member-grid">
        {shown.map((p) => (
          <article key={p.name} className={`card member-card ${p.online ? 'online' : ''}`}>
            <div className="member-top">
              <Avatar name={p.name} size={54} />
              <div className="grow">
                <h3>
                  {p.name}
                  {p.name === me ? <span className="tag you">YOU</span> : null}
                </h3>
                <small>{p.online ? '🟢 Online now' : '⚪ Offline'}</small>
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
          </article>
        ))}
      </div>
    </div>
  )
}
