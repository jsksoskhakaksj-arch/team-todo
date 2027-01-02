import type { Role } from './types'

// Star patch badges: Admin = red, Advisor = blue, Member = green.
const FILL: Record<Role, string> = { admin: '#c0392b', advisor: '#3d7fb8', member: '#5f9e3a' }
const STITCH: Record<Role, string> = { admin: '#f3e3c3', advisor: '#e6f0f8', member: '#eef5e1' }
const LABEL: Record<Role, string> = { admin: 'ADMIN', advisor: 'ADVISOR', member: 'MEMBER' }

function starPoints(outer: number, inner: number, cx: number, cy: number) {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (Math.PI / 5) * i - Math.PI / 2
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`)
  }
  return pts.join(' ')
}

const OUTER = starPoints(30, 13, 32, 33)
const INNER = starPoints(23, 10, 32, 33)

export function RoleStar({ role, size = 18 }: { role: Role; size?: number }) {
  return (
    <svg
      className={`role-star role-${role}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`${LABEL[role]} star`}
    >
      <title>{LABEL[role]}</title>
      <polygon points={OUTER} fill={FILL[role]} stroke="rgba(0,0,0,0.28)" strokeWidth="2" strokeLinejoin="round" />
      <polygon
        points={INNER}
        fill="none"
        stroke={STITCH[role]}
        strokeWidth="2.4"
        strokeDasharray="4.5 4"
        strokeLinejoin="round"
        opacity="0.92"
      />
    </svg>
  )
}
