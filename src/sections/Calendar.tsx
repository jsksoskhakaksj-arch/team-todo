import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Em, Empty, SectionHead } from '../ui'
import { dateStr, todayStr } from '../types'

type CalItem = {
  key: string
  kind: 'homework' | 'event' | 'announcement'
  title: string
  date: string
  time: string
  detail: string
  author: string
  icon: string
}

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']

function startOfWeek(d: Date) {
  const x = new Date(d)
  const day = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - day)
  x.setHours(0, 0, 0, 0)
  return x
}

export function Calendar({ ctx }: { ctx: Ctx }) {
  const { board, act, me, role } = ctx
  const staff = role === 'admin' || role === 'advisor'
  const [mode, setMode] = useState<'month' | 'week' | 'list'>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState<string | null>(null)
  const [form, setForm] = useState({ title: '', date: todayStr(), time: '', desc: '' })
  const today = todayStr()

  const items = useMemo<CalItem[]>(() => {
    const out: CalItem[] = []
    for (const h of board.homework) {
      if (!h.due) continue
      out.push({
        key: 'hw-' + h.id,
        kind: 'homework',
        title: h.title,
        date: h.due,
        time: '',
        detail: `${h.subject ? h.subject + ' · ' : ''}${h.assignee ? 'For ' + h.assignee + ' · ' : ''}${h.desc || 'Homework deadline'}`,
        author: h.author,
        icon: h.done ? '✅' : '📌',
      })
    }
    for (const e of board.events) {
      out.push({
        key: 'ev-' + e.id,
        kind: 'event',
        title: e.title,
        date: e.date,
        time: e.time,
        detail: e.desc || 'Team event',
        author: e.author,
        icon: '🎈',
      })
    }
    for (const a of board.announcements) {
      if (a.priority === 'normal') continue
      out.push({
        key: 'an-' + a.id,
        kind: 'announcement',
        title: a.title,
        date: dateStr(new Date(a.createdAt)),
        time: '',
        detail: a.desc || 'Announcement',
        author: a.author,
        icon: a.priority === 'urgent' ? '🚨' : '📢',
      })
    }
    return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  }, [board.homework, board.events, board.announcements])

  const byDate = useMemo(() => {
    const m = new Map<string, CalItem[]>()
    for (const it of items) {
      if (!m.has(it.date)) m.set(it.date, [])
      m.get(it.date)!.push(it)
    }
    return m
  }, [items])

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.date) return
    act('event.add', form)
    setForm({ title: '', date: todayStr(), time: '', desc: '' })
  }

  const monthLabel = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }).toUpperCase()
  const shift = (dir: number) => {
    const d = new Date(cursor)
    if (mode === 'week') d.setDate(d.getDate() + dir * 7)
    else d.setMonth(d.getMonth() + dir)
    setCursor(d)
  }

  const monthDays = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const start = startOfWeek(first)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return d
    })
  }, [cursor])

  const weekDays = useMemo(() => {
    const s = startOfWeek(cursor)
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(s)
      d.setDate(s.getDate() + i)
      return d
    })
  }, [cursor])

  const upcoming = items.filter((i) => i.date >= today)
  const selItems = selected ? byDate.get(selected) || [] : []

  return (
    <div>
      <SectionHead title="📅 Team Calendar" sub="Homework deadlines, events and important news in one place.">
        <div className="seg">
          {(['month', 'week', 'list'] as const).map((m) => (
            <button key={m} type="button" className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
              {m === 'month' ? 'MONTH' : m === 'week' ? 'WEEK' : 'UPCOMING'}
            </button>
          ))}
        </div>
      </SectionHead>

      <div className="cal-layout">
        <section className="card cal-card">
          {mode !== 'list' ? (
            <div className="cal-nav">
              <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Previous">
                ‹
              </button>
              <strong>{mode === 'week' ? `WEEK OF ${dateStr(weekDays[0]).slice(5)} – ${dateStr(weekDays[6]).slice(5)}` : monthLabel}</strong>
              <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Next">
                ›
              </button>
              <button type="button" className="link" onClick={() => setCursor(new Date())}>
                Today
              </button>
            </div>
          ) : null}

          {mode === 'month' ? (
            <>
              <div className="cal-week-head">
                {WEEKDAYS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="cal-grid">
                {monthDays.map((d) => {
                  const ds = dateStr(d)
                  const list = byDate.get(ds) || []
                  const other = d.getMonth() !== cursor.getMonth()
                  return (
                    <button
                      key={ds}
                      type="button"
                      className={`cal-day ${other ? 'dim' : ''} ${ds === today ? 'today' : ''} ${ds === selected ? 'sel' : ''} ${list.length ? 'has-items' : ''}`}
                      onClick={() => setSelected(ds)}
                    >
                      <span className="cal-num">{d.getDate()}</span>
                      {list.slice(0, 2).map((it) => (
                        <span key={it.key} className={`cal-dot ${it.kind}`} title={`${it.title} · ${it.author}`}>
                          <Em>{it.icon}</Em> {it.title}
                        </span>
                      ))}
                      {list.length > 2 ? <span className="cal-more">+{list.length - 2}</span> : null}
                    </button>
                  )
                })}
              </div>
            </>
          ) : null}

          {mode === 'week' ? (
            <div className="week-list">
              {weekDays.map((d) => {
                const ds = dateStr(d)
                const list = byDate.get(ds) || []
                return (
                  <div key={ds} className={`week-day ${ds === today ? 'today' : ''}`}>
                    <div className="week-date">
                      <strong>{WEEKDAYS[(d.getDay() + 6) % 7]}</strong>
                      <span>{d.getDate()}</span>
                    </div>
                    <div className="week-items">
                      {list.length === 0 ? <span className="muted">—</span> : list.map((it) => <ItemChip key={it.key} it={it} onClick={() => setSelected(ds)} />)}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : null}

          {mode === 'list' ? (
            upcoming.length === 0 ? (
              <Empty icon="🗓️" title="Nothing coming up" text="Add homework or an event with a date." />
            ) : (
              <ul className="up-list">
                {upcoming.map((it) => (
                  <li key={it.key}>
                    <span className="up-date">{it.date.slice(5)}</span>
                    <ItemChip it={it} onClick={() => setSelected(it.date)} />
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </section>

        <aside className="cal-side">
          <section className="card">
            <div className="card-head">
              <h3>{selected ? `📅 ${selected}` : '👆 Pick a day'}</h3>
            </div>
            {selected && selItems.length === 0 ? <p className="muted">No items on this day.</p> : null}
            <div className="stack tight">
              {selItems.map((it) => (
                <div key={it.key} className="cal-detail">
                  <strong>
                    <Em>{it.icon}</Em> {it.title}
                  </strong>
                  <small>
                    {it.kind}
                    {it.time ? ` · ${it.time}` : ''} · 👤 {it.author}
                  </small>
                  <p>{it.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {staff ? (
          <form className="card form-card" onSubmit={addEvent}>
            <div className="card-head">
              <h3>🎈 Add an event</h3>
            </div>
            <label>
              <span>WHAT</span>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Team meeting…" maxLength={120} />
            </label>
            <div className="two">
              <label>
                <span>DATE</span>
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </label>
              <label>
                <span>TIME</span>
                <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </label>
            </div>
            <label>
              <span>DETAILS</span>
              <input value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} placeholder="Optional" maxLength={400} />
            </label>
            <button type="submit" className="btn primary" disabled={!form.title.trim()}>
              ADD EVENT
            </button>
            <small className="muted">Added as {me}</small>
          </form>
          ) : (
            <section className="card">
              <p className="muted">🔒 เฉพาะ Admin และที่ปรึกษาเท่านั้นที่เพิ่มอีเวนต์ได้</p>
            </section>
          )}

          {board.events.length > 0 ? (
            <section className="card">
              <div className="card-head">
                <h3>🎈 Team events</h3>
              </div>
              <ul className="mini-list">
                {board.events.map((e) => (
                  <li key={e.id}>
                    <span className="pill active">{e.date.slice(5)}</span>
                    <span className="mini-title">
                      {e.title}
                      <small className="ev-author">👤 {e.author}</small>
                    </span>
                    {staff ? (
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={async () => {
                        const ok = await askConfirm(`ลบอีเวนต์ "${e.title}"? ลบแล้วกู้คืนไม่ได้`)
                        if (ok) act('event.delete', { id: e.id })
                      }}
                      aria-label="Delete event"
                    >
                      🗑
                    </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

function ItemChip({ it, onClick }: { it: CalItem; onClick: () => void }) {
  return (
    <button type="button" className={`cal-chip ${it.kind}`} onClick={onClick}>
      <span>
        <Em>{it.icon}</Em> {it.title}
        <small className="chip-author"> · 👤 {it.author}</small>
      </span>
      {it.time ? <small>{it.time}</small> : null}
    </button>
  )
}
