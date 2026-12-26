import { useMemo, useState } from 'react'
import type { Ctx } from '../ui'
import { askConfirm } from '../confirm'
import { Empty, SectionHead } from '../ui'
import { ZoomImage } from '../ImageBox'
import { fmtSize, fullTime, isMine, relTime } from '../types'

export function Files({ ctx }: { ctx: Ctx }) {
  const { board, act, me, upload, userId } = ctx
  const [folder, setFolder] = useState('GENERAL')
  const [newFolder, setNewFolder] = useState('')
  const [q, setQ] = useState('')
  const [active, setActive] = useState('ALL')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const folders = useMemo(() => {
    const s = new Set<string>(['GENERAL'])
    for (const f of board.files) s.add(f.folder || 'GENERAL')
    return [...s]
  }, [board.files])

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setErr('')
    setBusy(true)
    const target = (newFolder.trim() || folder).toUpperCase().slice(0, 40)
    try {
      for (const file of Array.from(files).slice(0, 5)) {
        if (file.size > 25 * 1024 * 1024) {
          setErr(`“${file.name}” is too large (max 25 MB).`)
          continue
        }
        const r = await upload(file)
        act('file.add', { ...r, folder: target })
      }
      setNewFolder('')
    } catch {
      setErr('Upload failed. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return board.files.filter(
      (f) =>
        (active === 'ALL' || (f.folder || 'GENERAL') === active) &&
        (!needle || f.name.toLowerCase().includes(needle) || f.author.toLowerCase().includes(needle)),
    )
  }, [board.files, active, q])

  return (
    <div>
      <SectionHead title="📁 File Library" sub="Shared documents and links for the team. Files stay here for everyone.">
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search files…" />
      </SectionHead>

      <section className="card form-card">
        <div className="form-grid">
          <label>
            <span>FOLDER</span>
            <select value={folder} onChange={(e) => setFolder(e.target.value)}>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>OR NEW FOLDER</span>
            <input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="e.g. REPORTS" maxLength={40} />
          </label>
        </div>
        <div className="form-foot">
          <label className={`btn primary file-btn ${busy ? 'disabled' : ''}`}>
            {busy ? 'UPLOADING…' : '⬆ UPLOAD FILES'}
            <input
              type="file"
              multiple
              className="sr-file"
              disabled={busy}
              onChange={(e) => {
                const list = e.target.files
                addFiles(list)
                e.target.value = ''
              }}
            />
          </label>
          <small className="muted">Up to 5 files at a time, max 25 MB each. Photos are resized automatically. Uploaded as {me}.</small>
          {err ? <small className="err">{err}</small> : null}
        </div>
      </section>

      <div className="folder-tabs">
        <button type="button" className={active === 'ALL' ? 'on' : ''} onClick={() => setActive('ALL')}>
          ALL ({board.files.length})
        </button>
        {folders.map((f) => (
          <button key={f} type="button" className={active === f ? 'on' : ''} onClick={() => setActive(f)}>
            📁 {f} ({board.files.filter((x) => (x.folder || 'GENERAL') === f).length})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty icon={q ? '🔍' : '📂'} title={q ? 'No files match' : 'No files here yet'} text={q ? 'Try another word.' : 'Upload a file above and share it with the team.'} />
      ) : (
        <div className="file-grid">
          {list.map((f) => {
            const isImg = (f.type || '').startsWith('image/') || (f.type || '') === 'image/gif'
            const mine = isMine(f, me, userId)
            return (
              <article key={f.id} className="card file-card">
                {isImg ? (
                  <div className="file-thumb">
                    <ZoomImage src={f.url} className="file-img" alt={f.name} />
                  </div>
                ) : (
                  <div className="file-ico">{f.type.includes('pdf') ? '📕' : f.type.includes('sheet') || f.name.match(/\.(xlsx?|csv)$/i) ? '📊' : f.name.match(/\.(zip|rar)$/i) ? '🗜️' : '📄'}</div>
                )}
                <div className="grow">
                  <a className="file-name" href={f.url} target="_blank" rel="noreferrer" download={f.name}>
                    {f.name}
                  </a>
                  <small>
                    {fmtSize(f.size)} · 📁 {f.folder} · {f.author} · {relTime(f.createdAt)}
                  </small>
                  {mine ? (
                    <label className="move-row">
                      <span>📁 ย้ายไปโฟลเดอร์</span>
                      <select
                        value={f.folder || 'GENERAL'}
                        onChange={(e) => act('file.update', { id: f.id, folder: e.target.value })}
                        aria-label={`Move ${f.name} to folder`}
                      >
                        {folders.map((fo) => (
                          <option key={fo} value={fo}>
                            {fo}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
                <div className="file-actions">
                  <a className="icon-btn" href={f.url} target="_blank" rel="noreferrer" title="Open">
                    ↗
                  </a>
                  {mine ? (
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Delete"
                      onClick={async () => {
                        const ok = await askConfirm(`ลบไฟล์ "${f.name}" ออกจากคลัง?`)
                        if (ok) act('file.delete', { id: f.id })
                      }}
                    >
                      🗑
                    </button>
                  ) : null}
                </div>
                <small className="sr-only">{fullTime(f.createdAt)}</small>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
