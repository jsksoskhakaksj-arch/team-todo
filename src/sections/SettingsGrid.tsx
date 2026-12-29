export function SettingsGrid({
  ownerName,
  isOwner,
  notify,
  canUseDesktop,
  onOpenSkin,
}: {
  ownerName: string
  isOwner: boolean
  notify: any
  canUseDesktop: boolean
  onOpenSkin: () => void
}) {
  return (
    <div className="settings-grid">
      <section className="card settings-card">
        <div className="card-head">
          <h3>👑 เจ้าของลิงก์</h3>
        </div>
        <p className="settings-owner">
          {ownerName ? (
            <>
              <strong>{ownerName}</strong>
              {isOwner ? <span className="tag you">YOU</span> : null}
            </>
          ) : (
            <strong>ยังไม่มีเจ้าของ</strong>
          )}
        </p>
        <p className="muted">
          คนแรกที่เปิดลิงก์บอร์ดนี้จะเป็นเจ้าของลิงก์ สมาชิกทั่วไปปักหมุดโพสต์หรือประกาศไม่ได้ มีเพียงเจ้าของลิงก์เท่านั้นที่ปักหมุดได้
        </p>
      </section>

      <section className="card settings-card">
        <div className="card-head">
          <h3>🔔 การแจ้งเตือน</h3>
        </div>
        <p className="muted">
          {notify.desktopOn
            ? 'เปิดอยู่ · ระบบจะแจ้งเตือนเมื่อมีข้อความ โพสต์ หรือการบ้านใหม่'
            : notify.permission === 'denied'
              ? 'เบราว์เซอร์บล็อกการแจ้งเตือนอยู่ · เปิดได้ในการตั้งค่าเบราว์เซอร์'
              : 'ปิดอยู่ · เปิดเพื่อรับแจ้งเตือนเมื่อแท็บนี้ถูกซ่อน'}
        </p>
        <div className="settings-actions">
          <button
            type="button"
            className={`btn ${notify.desktopOn ? '' : 'primary'}`}
            onClick={notify.toggleDesktop}
            disabled={!canUseDesktop}
          >
            {notify.desktopOn ? '🔕 ปิดการแจ้งเตือน' : '🔔 เปิดการแจ้งเตือน'}
          </button>
          <button type="button" className="btn" onClick={onOpenSkin}>
            🎨 เปลี่ยนสกิน
          </button>
        </div>
      </section>
    </div>
  )
}
