import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Avatar, Empty, SectionHead } from '../ui'
import { ExpandableText } from '../RichText'
import { formatDue, hwStatus, isHwDoneBy, isMine, profileOf, relTime, todayStr, type Homework as Hw } from '../types'
import { DuplicateWarn, findDuplicateHomework, flashDupeTarget } from '../duplicates'

const HW_VIEW_CSS = `
.note:not(.is-burning) { cursor: zoom-in; }
.hw-view {
  position: relative;
  width: 100%;
  max-width: 560px;
  background: #fff4b8;
  border-radius: 12px;
  padding: 32px 26px 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
  animation: popCard 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
  max-height: 90vh;
  overflow: auto;
}
.hw-view .note-title { font-size: 24px; line-height: 1.25; }
.hw-view .note-desc {
  font-size: 15px;
  line-height: 1.6;
  color: #4a4131;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.hw-view .note-meta { font-size: 13px; gap: 10px 14px; margin-top: 8px; }
.hw-view .note-meta dd { white-space: normal; overflow: visible; }
.hw-view-foot { display: flex; justify-content: flex-end; margin-top: 8px; }
`

const NOTE_COLORS = ['#fff4b8', '#ffd9e2', '#c9f2e0', '#cfe3ff', '#ffe2bd', '#e6d6ff']
const noteColor = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return NOTE_COLORS[h % NOTE_COLORS.length]
}

interface Draft {
  title: string
  subject: string
  assignee: string
  due: string
  desc: string
}
const emptyDraft = (me: string): Draft => ({ title: '', subject: '', assignee: me, due: '', desc: '' })

export function Homework({ ctx }: { ctx: Ctx }) {
  const { board, act, me } = ctx
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(me))
  const [editing, setEditing] = useState<Hw | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [dupes, setDupes] = useState<Hw[] | null>(null)
  const [, tick] = useState(0)
  const asked = useRef(new Set<string>())

  // Refresh statuses so "due soon" and "overdue" stay current.
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 15_000)
    return () => window.clearInterval(t)
  }, [])

  // Any client that sees an overdue note tells the server to start the burn.
  useEffect(() => {
    for (const h of board.homework) {
      if (hwStatus(h) === 'overdue' && !asked.current.has(h.id)) {
        asked.current.add(h.id)
        act('hw.burn', { id: h.id })
      }
    }
  }, [board.homework, act])

  useEffect(() => {
    setDupes(null)
  }, [draft.title, draft.subject, draft.desc])

  const addNow = () => {
    const title = draft.title.trim()
    if (!title) return
    act('hw.add', { ...draft, title })
    setDraft({ ...emptyDraft(me), subject: draft.subject })
    setDupes(null)
    setShowForm(false)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return
    const found = findDuplicateHomework(board.homework, { ...draft, title })
    if (found.length > 0) {
      setDupes(found)
      return
    }
    addNow()
  }

  // Notes I marked "ทำแล้ว" move to the end for me only.
  const notes = [...board.homework].sort((a, b) => {
    const ad = Number(isHwDoneBy(a, me, ctx.userId))
    const bd = Number(isHwDoneBy(b, me, ctx.userId))
    if (ad !== bd) return ad - bd
    return (a.due || '9999').localeCompare(b.due || '9999')
  })
  const burning = notes.filter((h) => h.burningAt)
  const live = notes.filter((h) => !h.burningAt)
  const viewing = viewingId ? board.homework.find((h) => h.id === viewingId) || null : null

  return (
    <div>
      <SectionHead title="📌 Homework Board" sub="Sticky notes hang here until they are done. Overdue notes burn and move to the archive.">
        <button type="button" className="btn primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? '✕ CLOSE' : '+ NEW HOMEWORK'}
        </button>
      </SectionHead>

      {showForm ? (
        <form className="card form-card" onSubmit={submit}>
          <div className="form-grid">
            <label className="f-title">
              <span>TITLE *</span>
              <input
                autoFocus
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Read chapter 4"
                maxLength={120}
              />
            </label>
            <label>
              <span>SUBJECT</span>
              <input
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                placeholder="Math, Science…"
                maxLength={40}
              />
            </label>
            <label>
              <span>RESPONSIBLE</span>
              <input
                value={draft.assignee}
                onChange={(e) => setDraft({ ...draft, assignee: e.target.value })}
                placeholder="Who does it?"
                maxLength={40}
              />
            </label>
            <label>
              <span>DEADLINE</span>
              <input type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} />
            </label>
            <label className="f-full">
              <span>DESCRIPTION</span>
              <textarea
                value={draft.desc}
                onChange={(e) => setDraft({ ...draft, desc: e.target.value })}
                placeholder="Details, pages, links…"
                maxLength={600}
                rows={2}
              />
            </label>
          </div>
          {dupes ? (
            <DuplicateWarn
              heading="พบโพสต์ที่อาจซ้ำ"
              badge="อาจเป็นงานเดียวกัน"
              openLabel="เปิดดูโพสต์เดิม"
              confirmLabel="ยืนยันโพสต์ใหม่"
              onCancel={() => setDupes(null)}
              onConfirm={addNow}
              rows={dupes.map((h) => ({
                key: h.id,
                title: h.title,
                detail: [h.subject, h.desc].filter(Boolean).join(' · '),
                meta: `ผู้โพสต์: ${h.author} · ${relTime(h.createdAt)}`,
                onOpen: () => flashDupeTarget('hw-' + h.id),
              }))}
            />
          ) : null}
          <div className="form-foot">
            <button type="submit" className="btn primary" disabled={!draft.title.trim()}>
              HANG IT ON THE BOARD
            </button>
          </div>
        </form>
      ) : null}

      {notes.length === 0 ? (
        <Empty icon="🪢" title="The board is empty" text="Add the first homework note and your team will see it right away." />
      ) : (
        <div className="board-wrap">
          <div className="string" aria-hidden="true" />
          <div className="board-grid">
            {[...live, ...burning].map((h, i) => (
              <NoteCard
                key={h.id}
                ctx={ctx}
                hw={h}
                index={i}
                onOpen={() => setViewingId(h.id)}
                onEdit={() => setEditing(h)}
                onDone={() => {
                  // Old single-done records: the person who ticked it can untick.
                  if (h.done && h.doneBy === me && (h.completedBy || []).length === 0) {
                    act('hw.update', { id: h.id, done: false })
                  } else {
                    act('hw.complete', { id: h.id })
                  }
                }}
                onArchive={() => act('hw.archive', { id: h.id })}
                onDelete={async () => {
                  const ok = await askConfirm(`ลบการบ้าน "${h.title}"? ลบแล้วกู้คืนไม่ได้`)
                  if (ok) act('hw.delete', { id: h.id })
                }}
              />
            ))}
          </div>
        </div>
      )}

      {viewing ? <NoteView ctx={ctx} hw={viewing} onClose={() => setViewingId(null)} /> : null}

      {editing ? (
        <EditModal
          hw={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            act('hw.update', { id: editing.id, ...patch })
            setEditing(null)
          }}
        />
      ) : null}
    </div>
  )
}

/** People who marked this homework as done, with their profile for the tap link. */
function donePeopleOf(ctx: Ctx, hw: Hw) {
  const out: { key: string; id: string; name: string }[] = []
  const seen = new Set<string>()
  const add = (id: string, name: string) => {
    const key = (id || name).toLowerCase()
    if (!name || seen.has(key)) return
    seen.add(key)
    out.push({ key, id, name })
  }
  for (const id of hw.completedBy || []) {
    if (id === ctx.userId) {
      add(id, ctx.me)
      continue
    }
    const fromBoard = (ctx.board.members || []).find((m) => m.id === id)
    const fromOnline = ctx.members.find((m) => m.id === id)
    const fromProfile = Object.values(ctx.board.profiles || {}).find((p) => p.userId === id)
    add(id, fromBoard?.name || fromOnline?.name || fromProfile?.name || '')
  }
  // Old records stored a single name in doneBy.
  if (hw.done && hw.doneBy && (hw.completedBy || []).length === 0) {
    const member = (ctx.board.members || []).find((m) => m.name === hw.doneBy)
    add(member?.id || '', hw.doneBy)
  }
  return out
}

function NoteCard({
  ctx,
  hw,
  index,
  onOpen,
  onEdit,
  onDone,
  onArchive,
  onDelete,
}: {
  ctx: Ctx
  hw: Hw
  index: number
  onOpen: () => void
  onEdit: () => void
  onDone: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const mine = isMine(hw, ctx.me, ctx.userId)
  const doneByMe = isHwDoneBy(hw, ctx.me, ctx.userId)
  const donePeople = donePeopleOf(ctx, hw)
  // Only the person who pressed "ทำแล้ว" sees the note crossed out.
  const rawStatus = hwStatus(hw)
  const st = doneByMe ? 'done' : rawStatus === 'done' ? 'active' : rawStatus
  const rot = ((index * 37) % 9) - 4
  const bg = noteColor(hw.subject || hw.title)
  const burning = Boolean(hw.burningAt)

  return (
    <article
      id={'hw-' + hw.id}
      className={`note ${st} ${burning ? 'is-burning' : ''}`}
      style={{ ['--rot' as any]: `${rot}deg`, background: burning ? '#e8e0d0' : bg, animationDelay: `${(index % 6) * 40}ms` }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, a, input, textarea, select')) return
        onOpen()
      }}
      title="กดเพื่อขยายอ่าน"
    >
      <span className="clip" aria-hidden="true" />
      <div className="note-top">
        {hw.subject ? <span className="subject">{hw.subject}</span> : <span className="subject ghost">GENERAL</span>}
        {st === 'overdue' || burning ? (
          <span className="badge overdue">🔥 OVERDUE</span>
        ) : st === 'soon' ? (
          <span className="badge soon">DUE SOON</span>
        ) : st === 'done' ? (
          <span className="badge done">✓ DONE</span>
        ) : (
          <span className="badge active">ACTIVE</span>
        )}
      </div>
      <h3 className="note-title">{hw.title}</h3>
      {hw.desc ? <ExpandableText text={hw.desc} className="note-desc" max={200} /> : null}
      {donePeople.length > 0 ? (
        <div className="note-done-row">
          <span className="note-done-label">✅ ทำแล้ว:</span>
          {donePeople.slice(0, 3).map((p) => (
            <button
              key={p.key}
              type="button"
              className="done-person"
              onClick={() => ctx.openProfile(p.name)}
              title={`ดูโปรไฟล์ ${p.name}`}
            >
              <Avatar name={p.name} size={16} src={profileOf(ctx.board, p.name, p.id)?.avatar} />
              <span>{p.name}</span>
            </button>
          ))}
          {donePeople.length > 3 ? <span className="done-more">+{donePeople.length - 3}</span> : null}
        </div>
      ) : null}
      <dl className="note-meta">
        <div>
          <dt>WHO</dt>
          <dd>{hw.assignee || 'Anyone'}</dd>
        </div>
        <div>
          <dt>DUE</dt>
          <dd>{formatDue(hw.due)}</dd>
        </div>
        <div>
          <dt>BY</dt>
          <dd>{hw.author}</dd>
        </div>
        <div>
          <dt>ADDED</dt>
          <dd>{relTime(hw.createdAt)}</dd>
        </div>
      </dl>

      <div className="note-actions">
        <button
          type="button"
          className={`chip-btn done-btn ${doneByMe ? 'on' : ''}`}
          onClick={onDone}
          disabled={burning}
          title={doneByMe ? 'ยกเลิกว่าทำแล้ว (เฉพาะของฉัน)' : 'ขีดงานนี้ว่า ทำแล้ว เฉพาะของฉัน'}
        >
          {doneByMe ? '✓ ทำแล้ว · ยกเลิก' : '✓ ทำแล้ว'}
        </button>
        {mine ? (
          <>
            <button type="button" className="chip-btn" onClick={onEdit} disabled={burning}>
              ✎ EDIT
            </button>
            <button type="button" className="chip-btn" onClick={onArchive} disabled={burning} title="Move to archive">
              🗄
            </button>
            <button type="button" className="chip-btn danger" onClick={onDelete} disabled={burning} title="Delete">
              🗑
            </button>
          </>
        ) : null}
      </div>

      {burning ? (
        <div className="fire" aria-hidden="true">
          <span className="flame f1" />
          <span className="flame f2" />
          <span className="flame f3" />
          <span className="smoke s1" />
          <span className="smoke s2" />
          <span className="smoke s3" />
          <span className="ash a1" />
          <span className="ash a2" />
          <span className="ash a3" />
        </div>
      ) : null}
    </article>
  )
}

function NoteView({ ctx, hw, onClose }: { ctx: Ctx; hw: Hw; onClose: () => void }) {
  const doneByMe = isHwDoneBy(hw, ctx.me, ctx.userId)
  const donePeople = donePeopleOf(ctx, hw)
  const rawStatus = hwStatus(hw)
  const st = doneByMe ? 'done' : rawStatus === 'done' ? 'active' : rawStatus
  const bg = noteColor(hw.subject || hw.title)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <>
    <style>{HW_VIEW_CSS}</style>
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="hw-view" style={{ background: bg }} onClick={(e) => e.stopPropagation()}>
        <span className="clip" aria-hidden="true" />
        <div className="note-top">
          {hw.subject ? <span className="subject">{hw.subject}</span> : <span className="subject ghost">GENERAL</span>}
          {st === 'overdue' ? (
            <span className="badge overdue">🔥 OVERDUE</span>
          ) : st === 'soon' ? (
            <span className="badge soon">DUE SOON</span>
          ) : st === 'done' ? (
            <span className="badge done">✓ DONE</span>
          ) : (
            <span className="badge active">ACTIVE</span>
          )}
        </div>
        <h3 className="note-title">{hw.title}</h3>
        {hw.desc ? <p className="note-desc">{hw.desc}</p> : null}
        {donePeople.length > 0 ? (
          <div className="note-done-row">
            <span className="note-done-label">✅ ทำแล้ว:</span>
            {donePeople.map((p) => (
              <span key={p.key} className="done-person">
                <Avatar name={p.name} size={16} src={profileOf(ctx.board, p.name, p.id)?.avatar} />
                <span>{p.name}</span>
              </span>
            ))}
          </div>
        ) : null}
        <dl className="note-meta">
          <div>
            <dt>WHO</dt>
            <dd>{hw.assignee || 'Anyone'}</dd>
          </div>
          <div>
            <dt>DUE</dt>
            <dd>{formatDue(hw.due)}</dd>
          </div>
          <div>
            <dt>BY</dt>
            <dd>{hw.author}</dd>
          </div>
          <div>
            <dt>ADDED</dt>
            <dd>{relTime(hw.createdAt)}</dd>
          </div>
        </dl>
        <div className="hw-view-foot">
          <button type="button" className="btn primary" onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
    </div>
    </>,
    document.body,
  )
}

function EditModal({ hw, onClose, onSave }: { hw: Hw; onClose: () => void; onSave: (patch: Partial<Hw>) => void }) {
  const [d, setD] = useState({
    title: hw.title,
    subject: hw.subject,
    assignee: hw.assignee,
    due: hw.due || todayStr(),
    desc: hw.desc,
  })
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (d.title.trim()) onSave({ ...d, title: d.title.trim() })
        }}
      >
        <h3>✎ EDIT HOMEWORK</h3>
        <div className="form-grid">
          <label className="f-title">
            <span>TITLE</span>
            <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={120} autoFocus />
          </label>
          <label>
            <span>SUBJECT</span>
            <input value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} maxLength={40} />
          </label>
          <label>
            <span>RESPONSIBLE</span>
            <input value={d.assignee} onChange={(e) => setD({ ...d, assignee: e.target.value })} maxLength={40} />
          </label>
          <label>
            <span>DEADLINE</span>
            <input type="date" value={d.due} onChange={(e) => setD({ ...d, due: e.target.value })} />
          </label>
          <label className="f-full">
            <span>DESCRIPTION</span>
            <textarea rows={3} value={d.desc} onChange={(e) => setD({ ...d, desc: e.target.value })} maxLength={600} />
          </label>
        </div>
        <div className="form-foot">
          <button type="button" className="btn" onClick={onClose}>
            CANCEL
          </button>
          <button type="submit" className="btn primary" disabled={!d.title.trim()}>
            SAVE
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
