import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Em, Empty, SectionHead } from '../ui'
import { formatDue, fullTime, relTime, type ArchiveRec } from '../types'

const KIND_LABEL: Record<string, string> = {
  homework: '📌 Homework',
  announcement: '📢 Announcement',
  post: '💬 Post',
}

const REASON_LABEL: Record<string, string> = {
  burned: '🔥 Burned after deadline',
  manual: '🗄 Archived by the team',
}

export function Archive({ ctx }: { ctx: Ctx }) {
  const { board, act } = ctx
  const [kind, setKind] = useState<'all' | ArchiveRec['kind']>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return board.archive.filter(
      (r) =>
        (kind === 'all' || r.kind === kind) &&
        (!needle ||
          r.title.toLowerCase().includes(needle) ||
          String(r.data?.desc || r.data?.text || '').toLowerCase().includes(needle) ||
          (r.data?.author || '').toLowerCase().includes(needle)),
    )
  }, [board.archive, kind, q])

  return (
    <div>
      <SectionHead title="🗄 Archive" sub="Old notes, news and posts live here. Nothing is lost — you can look back or restore homework.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search the archive…" />
      </SectionHead>

      <div className="folder-tabs">
        {(['all', 'homework', 'announcement', 'post'] as const).map((k) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            <Em>{k === 'all' ? `ALL (${board.archive.length})` : `${KIND_LABEL[k]} (${board.archive.filter((r) => r.kind === k).length})`}</Em>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty
          icon="🗃️"
          title={board.archive.length === 0 ? 'The archive is empty' : 'Nothing matches'}
          text={board.archive.length === 0 ? 'Homework that is done, overdue notes that burn, and old posts will be kept here.' : 'Try another search or filter.'}
        />
      ) : (
        <div className="stack">
          {list.map((r) => {
            const d = r.data || {}
            const isOpen = open === r.id
            return (
              <article key={r.id} className={`card archive-card ${r.reason}`}>
                <div className="archive-head">
                  <div className="grow">
                    <div className="row-inline">
                      <span className={`tag ${r.kind}`}>
                        <Em>{KIND_LABEL[r.kind] || r.kind}</Em>
                      </span>
                      {r.reason === 'burned' ? <span className="tag burned">🔥 BURNED</span> : null}
                      {r.kind === 'homework' && d.done ? <span className="tag done">✓ WAS DONE</span> : null}
                    </div>
                    <h3>{r.title}</h3>
                    <small>
                      {r.data?.author ? `${r.data.author} · ` : ''}
                      {REASON_LABEL[r.reason] || r.reason} · {relTime(r.archivedAt)}
                    </small>
                  </div>
                  <button type="button" className="btn small" onClick={() => setOpen(isOpen ? null : r.id)}>
                    {isOpen ? 'HIDE' : 'VIEW'}
                  </button>
                </div>

                {isOpen ? (
                  <div className="archive-body">
                    {r.kind === 'homework' ? (
                      <dl className="archive-meta">
                        <div>
                          <dt>SUBJECT</dt>
                          <dd>{d.subject || '—'}</dd>
                        </div>
                        <div>
                          <dt>RESPONSIBLE</dt>
                          <dd>{d.assignee || '—'}</dd>
                        </div>
                        <div>
                          <dt>DEADLINE</dt>
                          <dd>{formatDue(d.due || '')}</dd>
                        </div>
                        <div>
                          <dt>ADDED</dt>
                          <dd>{fullTime(d.createdAt || r.archivedAt)}</dd>
                        </div>
                      </dl>
                    ) : null}
                    {d.desc || d.text ? <p className="archive-text">{d.desc || d.text}</p> : null}
                    {d.image ? <img className="post-img" src={d.image} alt="" loading="lazy" /> : null}
                    {Array.isArray(d.comments) && d.comments.length > 0 ? (
                      <div className="archive-comments">
                        <small>{d.comments.length} comment{d.comments.length > 1 ? 's' : ''} at the time</small>
                        {d.comments.slice(0, 5).map((c: any) => (
                          <p key={c.id}>
                            <strong>{c.author}:</strong> {c.text}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="form-foot">
                  {r.kind === 'homework' ? (
                    <button
                      type="button"
                      className="btn primary small"
                      onClick={() => {
                        act('hw.restore', { id: r.id })
                        setOpen(null)
                      }}
                    >
                      ↺ RESTORE TO BOARD
                    </button>
                  ) : null}
                  <span className="spacer" />
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={async () => {
                      const ok = await askConfirm(`ลบ "${r.title}" ออกจากคลังถาวร? กู้คืนไม่ได้`, { title: 'ลบถาวร?' })
                      if (ok) act('archive.delete', { id: r.id })
                    }}
                  >
                    DELETE FOREVER
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
