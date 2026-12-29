import type { GoogleUser } from '../useAuth'

export function SettingsGoogle({
  configured,
  googleUser,
  authBusy,
  googleBtnRef,
  googleErr,
  onSignOut,
}: {
  configured: boolean
  googleUser: GoogleUser | null
  authBusy: boolean
  googleBtnRef: any
  googleErr: string
  onSignOut: () => void
}) {
  return (
    <section className="card settings-card">
      <div className="card-head">
        <h3>🔐 บัญชี Google</h3>
      </div>
      {!configured ? (
        <p className="muted">
          ยังไม่ได้ตั้งค่า Google Client ID บนเซิร์ฟเวอร์ ผู้ดูแลต้องตั้งค่า environment variable GOOGLE_CLIENT_ID จึงจะใช้ได้
        </p>
      ) : googleUser ? (
        <div className="google-linked">
          {googleUser.picture ? (
            <img src={googleUser.picture} alt="" className="google-avatar" />
          ) : null}
          <div>
            <strong>{googleUser.name || googleUser.email}</strong>
            <p className="muted" style={{ margin: 0 }}>{googleUser.email}</p>
            <p className="muted" style={{ margin: 0 }}>ผูกกับบัญชีนี้แล้ว · เปิดผ่านอุปกรณ์อื่นด้วย Google ได้</p>
          </div>
          <div className="settings-actions" style={{ marginTop: 12 }}>
            <button type="button" className="btn" onClick={onSignOut}>
              ออกจากระบบ Google
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="muted">
            ผูกบัญชี Google กับ User ID เดิมนี้ เพื่อเปิดใช้งานบนอุปกรณ์หรือเบราว์เซอร์อื่นได้โดยไม่สูญเสียข้อมูล
          </p>
          {authBusy ? <p className="muted">กำลังตรวจสอบบัญชี…</p> : null}
          <div ref={googleBtnRef} className="google-btn-wrap" />
          {googleErr ? <p className="muted">{googleErr}</p> : null}
        </>
      )}
    </section>
  )
}
