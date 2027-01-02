import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Member, Role, Workspace } from './types'
import { initials } from './types'

export const PALETTE = ['#e5484d', '#2f9e6e', '#d98a1f', '#3b6fd4', '#9b59d0', '#0f8b94', '#d24b86']

/** Re-render every 30 s so “ออนไลน์ล่าสุด … ที่แล้ว” stays current. */
export function useMinuteTick() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000)
    return () => window.clearInterval(id)
  }, [])
}

export function colorOf(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export interface Ctx {
  board: Workspace
  members: Member[]
  me: string
  userId: string
  act: (kind: string, data?: Record<string, unknown>) => void
  upload: (f: File, maxSide?: number) => Promise<{ url: string; name: string; size: number; type: string }>
  openProfile: (name: string) => void
  openNameGate: () => void
  /** True for the person who opened this board link first. */
  isOwner: boolean
  /** ADMIN (owner + chosen), ADVISOR, or MEMBER. */
  role: Role
}

export function Avatar({ name, size = 30, src }: { name: string; size?: number; src?: string }) {
  if (src) {
    return (
      <img
        className="av av-img"
        src={src}
        alt={name}
        title={name}
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      className="av"
      style={{ background: colorOf(name), width: size, height: size, fontSize: size * 0.38 }}
      title={name}
    >
      {initials(name || '?')}
    </span>
  )
}

export function Empty({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  )
}

export function SectionHead({
  title,
  sub,
  children,
}: {
  title: string
  sub: string
  children?: React.ReactNode
}) {
  return (
    <div className="sec-head">
      <div>
        <h2>
          <Em>{title}</Em>
        </h2>
        <p>{sub}</p>
      </div>
      {children ? <div className="sec-tools">{children}</div> : null}
    </div>
  )
}

// Emoji that the HANGYON SNK skin swaps for pictures (see skins-ember-emo.css).
// Other skins keep showing the normal emoji.
export type EmoKind = 'pin' | 'megaphone' | 'chat' | 'people'
const EMO_CHAR: Record<EmoKind, string> = { pin: '📌', megaphone: '📢', chat: '💬', people: '👥' }
const EMO_KIND: Record<string, EmoKind> = { '📌': 'pin', '📢': 'megaphone', '💬': 'chat', '👥': 'people' }

export function Emo({ k }: { k: EmoKind }) {
  return (
    <span className={`emo emo-${k}`} role="img" aria-label={k}>
      <span className="emo-ch" aria-hidden="true">
        {EMO_CHAR[k]}
      </span>
    </span>
  )
}

/** Renders a string and turns 📌 📢 💬 👥 inside it into <Emo/>. */
export function Em({ children }: { children?: ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>
  const parts = children.split(/(📌|📢|💬|👥)/)
  return (
    <>
      {parts.map((p, i) => (EMO_KIND[p] ? <Emo key={i} k={EMO_KIND[p]} /> : p))}
    </>
  )
}
