import { useEffect, useRef, useState } from 'react'
import type { Ctx } from '../ui'
import { Avatar, Emo, Empty } from '../ui'
import { formatDue, hwStatus, profileOf, relTime } from '../types'

export function Home({ ctx, go }: { ctx: Ctx; go: (id: any) => void }) {
  const { board, members, me } = ctx
  const hw = board.homework
  const open = hw.filter((h) => !h.done && hwStatus(h) !== 'burning')
  const dueSoon = hw
    .filter((h) => !h.done && h.due)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 4)
  const ann = board.announcements
  const posts = board.posts
  const latestAnn = [...ann].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt)[0]
  const latestPost = [...posts].sort((a, b) => b.createdAt - a.createdAt)[0]

  return (
    <div className="page-home">
      <section className="hero">
        <div>
          <p className="hero-hi">HI, {me.toUpperCase()} 👋</p>
          <h1>
            Welcome back to <span>our bulletin board</span>
          </h1>
          <p className="hero-sub">
            Homework hangs on strings. Overdue notes burn to ash. Everything else stays in our shared memory.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn primary" onClick={() => go('homework')}>
              <Emo k="pin" /> Open homework board
            </button>
            <button type="button" className="btn" onClick={() => go('community')}>
              <Emo k="chat" /> Jump to community
            </button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-note n1">📚<br />HOMEWORK</div>
          <div className="hero-note n2">
            <Emo k="megaphone" />
            <br />
            NEWS
          </div>
          <div className="hero-note n3">🔥</div>
        </div>
      </section>

      <section className="stat-grid">
        <button type="button" className="stat-card" onClick={() => go('homework')}>
          <span className="stat-ico">
            <Emo k="pin" />
          </span>
          <strong>{open.length}</strong>
          <small>OPEN HOMEWORK</small>
        </button>
        <button type="button" className="stat-card" onClick={() => go('announcements')}>
          <span className="stat-ico">
            <Emo k="megaphone" />
          </span>
          <strong>{ann.length}</strong>
          <small>ANNOUNCEMENTS</small>
        </button>
        <button type="button" className="stat-card" onClick={() => go('community')}>
          <span className="stat-ico">
            <Emo k="chat" />
          </span>
          <strong>{posts.length}</strong>
          <small>COMMUNITY POSTS</small>
        </button>
        <button type="button" className="stat-card" onClick={() => go('members')}>
          <span className="stat-ico">
            <Emo k="people" />
          </span>
          <strong>{members.length}</strong>
          <small>ONLINE NOW</small>
        </button>
      </section>

      <div className="home-cols">
        <section className="card">
          <div className="card-head">
            <h3>⏰ Coming up</h3>
            <button type="button" className="link" onClick={() => go('calendar')}>
              Calendar →
            </button>
          </div>
          {dueSoon.length === 0 ? (
            <Empty icon="🌤️" title="Nothing due yet" text="Add homework and it will show up here." />
          ) : (
            <ul className="mini-list">
              {dueSoon.map((h) => {
                const st = hwStatus(h)
                return (
                  <li key={h.id} onClick={() => go('homework')}>
                    <span className={`pill ${st}`}>{st === 'overdue' ? 'OVERDUE' : st === 'soon' ? 'DUE SOON' : formatDue(h.due)}</span>
                    <span className="mini-title">{h.title}</span>
                    <small>{h.assignee || h.author}</small>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h3>
              <Emo k="megaphone" /> Latest announcement
            </h3>
            <button type="button" className="link" onClick={() => go('announcements')}>
              All →
            </button>
          </div>
          {!latestAnn ? (
            <Empty icon="📭" title="No announcements" text="Post one so everyone hears about it." />
          ) : (
            <div className="home-ann">
              <span className={`prio-tag ${latestAnn.priority}`}>{latestAnn.priority}</span>
              <h4>{latestAnn.title}</h4>
              <p>{latestAnn.desc || 'No details.'}</p>
              <small>
                {latestAnn.author} · {relTime(latestAnn.createdAt)}
              </small>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h3>
              <Emo k="chat" /> From the community
            </h3>
            <button type="button" className="link" onClick={() => go('community')}>
              All →
            </button>
          </div>
          {!latestPost ? (
            <Empty icon="🫧" title="Quiet in here" text="Say hi to your team." />
          ) : (
            <div className="home-post">
              <div className="row-inline">
                <Avatar name={latestPost.author} size={26} src={profileOf(board, latestPost.author, latestPost.authorId)?.avatar} />
                <strong>{latestPost.author}</strong>
                <small>{relTime(latestPost.createdAt)}</small>
              </div>
              <p>{latestPost.text.slice(0, 160)}</p>
            </div>
          )}
        </section>
      </div>

      <section className="card notes-card">
        <div className="card-head">
          <h3>📝 Team notes</h3>
        </div>
        <NotesBox notes={board.notes} act={ctx.act} />
      </section>
    </div>
  )
}

function NotesBox({ notes, act }: { notes: string; act: Ctx['act'] }) {
  const [draft, setDraft] = useState(notes)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setDraft(notes)
  }, [notes])

  return (
    <textarea
      className="notes-box"
      value={draft}
      rows={4}
      maxLength={8000}
      placeholder="Write team notes here… everyone in the team can see and edit this."
      aria-label="Team notes"
      onFocus={() => {
        focused.current = true
      }}
      onChange={(e) => {
        setDraft(e.target.value)
        act('notes.update', { notes: e.target.value })
      }}
      onBlur={() => {
        focused.current = false
        setDraft(notes)
      }}
    />
  )
}
