import { RELEASES } from '../releases'

export function SettingsReleases({ appVersion }: { appVersion: string }) {
  return (
    <section className="card release-card">
      <div className="card-head">
        <h3>🗂 ประวัติการอัพเดท</h3>
        <span className="muted">เริ่มนับที่ UP 1.0 → {appVersion}</span>
      </div>
      <ol className="release-list">
        {[...RELEASES].reverse().map((r) => (
          <li key={r.ver} className={`release ${r.ver === appVersion ? 'current' : ''}`}>
            <div className="release-rail" aria-hidden="true">
              <span className="release-dot" />
            </div>
            <div className="release-body">
              <div className="release-top">
                <strong className="release-ver">{r.ver}</strong>
                <span className="release-date">{r.date}</span>
                {r.ver === appVersion ? <span className="tag you">LATEST</span> : null}
              </div>
              <h4>{r.title}</h4>
              <ul>
                {r.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
