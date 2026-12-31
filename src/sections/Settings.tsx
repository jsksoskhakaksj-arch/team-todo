import { useEffect, useRef, useState } from 'react'
import type { Ctx } from '../ui'
import { SectionHead } from '../ui'
import type { NotificationsApi } from '../notifications'
import type { GoogleUser } from '../useAuth'
import { useGoogleAuth } from '../useGoogleAuth'
import { SettingsGrid } from './SettingsGrid'
import { SettingsGoogle } from './SettingsGoogle'
import { SettingsReleases } from './SettingsReleases'

export const APP_VERSION = 'UP 6.6'

export function Settings({
  ctx,
  notify,
  onOpenSkin,
  clientId,
  configured,
  googleUser,
  authBusy,
  onCredential,
  onSignOut,
}: {
  ctx: Ctx
  notify: NotificationsApi
  onOpenSkin: () => void
  clientId: string
  configured: boolean
  googleUser: GoogleUser | null
  authBusy: boolean
  onCredential: (credential: string) => void
  onSignOut: () => void
}) {
  const { board, members, me, userId } = ctx
  const ownerName =
    board.ownerId && board.ownerId === userId
      ? me
      : (board.members || []).find((m) => m.id === board.ownerId)?.name ||
        Object.values(board.profiles || {}).find((p) => p.userId === board.ownerId)?.name ||
        members.find((m) => m.id === board.ownerId)?.name ||
        ''
  const isOwner = Boolean(board.ownerId && board.ownerId === userId)
  const perm = notify.permission
  const canUseDesktop = perm !== 'unsupported' && perm !== 'denied'

  const { googleBtnRef, googleErr } = useGoogleAuth(configured, clientId, onCredential)

  return (
    <div className="settings-page">
      <SectionHead title="⚙️ Settings" sub="ข้อมูลอัพเดททั้งหมดตั้งแต่เริ่มสร้าง วิธีติดต่อผู้พัฒนา และการตั้งค่าด่วน">
        <span className="version-badge">เวอร์ชันปัจจุบัน · {APP_VERSION}</span>
      </SectionHead>

      <SettingsGrid
        ownerName={ownerName}
        isOwner={isOwner}
        notify={notify}
        canUseDesktop={canUseDesktop}
        onOpenSkin={onOpenSkin}
      />

      <SettingsGoogle
        configured={configured}
        googleUser={googleUser}
        authBusy={authBusy}
        googleBtnRef={googleBtnRef}
        googleErr={googleErr}
        onSignOut={onSignOut}
      />

      <SettingsReleases appVersion={APP_VERSION} />

      <footer className="dev-credit">
        <span>ติดต่อผู้พัฒนา</span>
        <strong>Dev. and Peem</strong>
        <a href="https://instagram.com/peem_pakapon03" target="_blank" rel="noreferrer">
          IG: peem_pakapon03
        </a>
      </footer>
    </div>
  )
}
