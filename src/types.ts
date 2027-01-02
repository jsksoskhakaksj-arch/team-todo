export interface Member {
  id: string
  name: string
  color: string
  joinedAt: number
  self?: boolean
  /** Number of this user on the board, in join order (1, 2, 3…). */
  no?: number
}

export type ConnStatus = 'connecting' | 'live' | 'offline'

export interface Homework {
  id: string
  title: string
  subject: string
  desc: string
  assignee: string
  author: string
  authorId?: string
  due: string
  createdAt: number
  done: boolean
  doneBy?: string
  /** User ids of members who pressed "ทำแล้ว" for this homework. */
  completedBy?: string[]
  completedAt?: Record<string, number>
  burningAt?: number
  updatedAt?: number
}

export interface Comment {
  id: string
  author: string
  authorId?: string
  text: string
  parent?: string
  image?: string
  createdAt: number
}

export type AnnPriority = 'normal' | 'important' | 'urgent'

export interface Announcement {
  id: string
  title: string
  desc: string
  author: string
  authorId?: string
  priority: AnnPriority
  pinned: boolean
  image?: string
  createdAt: number
  comments: Comment[]
  reactions: Record<string, string[]>
}

export interface Attachment {
  url: string
  name: string
  size: number
  type: string
}

export type PostCat = 'work' | 'fun'

export interface Post {
  id: string
  author: string
  authorId?: string
  text: string
  cat?: PostCat
  image?: string
  files?: Attachment[]
  createdAt: number
  pinned: boolean
  likes: string[]
  comments: Comment[]
  editedAt?: number
}

export interface ChatMessage {
  id: string
  author: string
  authorId?: string
  to: string
  text: string
  image?: string
  files?: Attachment[]
  audio?: Attachment | null
  /** User ids of other members who have read this message. */
  readBy?: string[]
  /** Id of the message this one answers. */
  replyTo?: string
  createdAt: number
}

export interface Profile {
  name: string
  userId?: string
  bio: string
  avatar?: string
  color?: string
  /** Number of this user on the board, in join order. */
  no?: number
  privacy: { showPosts: boolean }
  updatedAt: number
}

export interface EventItem {
  id: string
  title: string
  date: string
  time: string
  desc: string
  author: string
  createdAt: number
}

export interface FileItem {
  id: string
  name: string
  url: string
  size: number
  type: string
  folder: string
  author: string
  authorId?: string
  createdAt: number
}

export interface ArchiveRec {
  id: string
  kind: 'homework' | 'announcement' | 'post'
  title: string
  data: any
  reason: string
  archivedAt: number
  archivedBy: string
}

export interface BoardMember {
  id: string
  name: string
  color?: string
  joinedAt: number
  lastSeen?: number
  /** How this person wants their status shown. Missing means 'online'. */
  statusMode?: StatusMode
  /** Number of this user on the board, in join order (1, 2, 3…). */
  no?: number
  /** Advisor role. Admin comes from board.ownerId / board.admins. */
  role?: 'advisor'
}

/** Board role: Admin (owner + chosen), Advisor, or Member. */
export type Role = 'admin' | 'advisor' | 'member'

/** Advisor request to edit or delete another member's post. Only Admin decides. */
export interface ApprovalRequest {
  id: string
  postId: string
  action: 'edit' | 'delete'
  text?: string
  byId: string
  byName: string
  createdAt: number
}

/** Presence display: normal online/offline, do not disturb, or hidden. */
export type StatusMode = 'online' | 'dnd' | 'hidden'

/** Accepted link between a primary ID and an alternate ID of one person. */
export interface IdLink {
  id: string
  /** User id that sent the request (primary ID). */
  a: string
  /** User id that accepted (alternate ID). */
  b: string
  createdAt: number
}

/** Open request to link another user id as an alternate ID. */
export interface IdLinkRequest {
  id: string
  fromId: string
  fromName: string
  toId: string
  toName: string
  createdAt: number
}

export interface Workspace {
  id: string
  name: string
  notes: string
  homework: Homework[]
  announcements: Announcement[]
  posts: Post[]
  events: EventItem[]
  files: FileItem[]
  archive: ArchiveRec[]
  profiles: Record<string, Profile>
  chat: ChatMessage[]
  /** User id of the person who opened this board link first. */
  ownerId?: string
  /** Extra Admin user ids (besides the link owner). */
  admins?: string[]
  /** Open Advisor requests to edit or delete posts. */
  approvals?: ApprovalRequest[]
  /** Everyone who has joined this board at least once. */
  members?: BoardMember[]
  /** Primary ID <-> alternate ID links accepted on this board. */
  idLinks?: IdLink[]
  /** Open alternate-ID requests waiting for the other ID to accept. */
  idLinkRequests?: IdLinkRequest[]
  createdAt: number
}

export type HwStatus = 'done' | 'burning' | 'overdue' | 'soon' | 'active'

export const REACTIONS = ['👍', '❤️', '🔥', '😂', '🎉']
export const POST_CATS: Record<PostCat, string> = { work: '📚 งาน', fun: '🎮 เล่น' }

/** True when the current user owns an item. Old items fall back to the name. */
export function isMine(item: { author?: string; authorId?: string }, me: string, userId: string) {
  if (!item) return false
  return item.authorId ? item.authorId === userId : item.author === me
}

export function profileOf(board: Workspace, name: string, userId?: string): Profile | null {
  const p = board.profiles || {}
  if (userId && p[userId]) return p[userId]
  // Profiles are stored by user id. Old records were stored by name.
  const exact = Object.values(p).find((v) => v.name === name && (!userId || !v.userId || v.userId === userId))
  if (exact) return exact
  const legacy = p[name.toLowerCase()]
  if (legacy && (!userId || !legacy.userId || legacy.userId === userId)) return legacy
  return null
}

/** Find the user id that belongs to a name (presence, items, then profiles). */
export function userIdOf(ctx: { board: Workspace; members: Member[]; me: string; userId: string }, name: string): string {
  if (name === ctx.me) return ctx.userId
  const m = ctx.members.find((x) => x.name === name)
  if (m) return m.id
  // Members who joined before and are offline now still keep their id on the board.
  const saved = (ctx.board.members || []).find((x) => x.name === name)
  if (saved) return saved.id
  const lists = [ctx.board.posts, ctx.board.announcements, ctx.board.files, ctx.board.homework, ctx.board.events, ctx.board.chat]
  for (const list of lists as { author?: string; authorId?: string }[][]) {
    const hit = (list || []).find((x) => x && x.author === name && x.authorId)
    if (hit && hit.authorId) return hit.authorId
  }
  const prof = Object.values(ctx.board.profiles || {}).find((v) => v.name === name && v.userId)
  return prof?.userId || ''
}
/** Board user number, shown as #0001. Empty when the person has no number yet. */
export function userNo(no?: number) {
  return no ? `#${String(no).padStart(4, '0')}` : ''
}

/** Stable number for a person: board member record first, then presence. */
export function noOf(ctx: { board: Workspace; members: Member[] }, name: string, userId?: string) {
  const saved = (ctx.board.members || []).find((m) => (userId ? m.id === userId : m.name === name))
  if (saved?.no) return saved.no
  const live = ctx.members.find((m) => (userId ? m.id === userId : m.name === name))
  return live?.no
}

/** Role of a user id on this board. */
export function roleOf(board: Workspace, userId?: string): Role {
  if (!userId) return 'member'
  if (board.ownerId === userId || (board.admins || []).includes(userId)) return 'admin'
  const m = (board.members || []).find((x) => x && x.id === userId)
  return m?.role === 'advisor' ? 'advisor' : 'member'
}

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', advisor: 'ที่ปรึกษา', member: 'สมาชิก' }

/** How many times this person posted or did something on the board. */
export function activityCountOf(board: Workspace, userId?: string, name?: string): number {
  const who = name || (userId ? nameOfId(board, userId) : '')
  const mine = (x: { author?: string; authorId?: string }) =>
    userId && x.authorId ? x.authorId === userId : Boolean(who) && x.author === who
  let n = 0
  for (const p of board.posts || []) {
    if (mine(p)) n++
    for (const c of p.comments || []) if (mine(c)) n++
  }
  for (const a of board.announcements || []) {
    if (mine(a)) n++
    for (const c of a.comments || []) if (mine(c)) n++
  }
  for (const h of board.homework || []) {
    if (mine(h)) n++
    if (userId && (h.completedBy || []).includes(userId)) n++
  }
  for (const f of board.files || []) if (mine(f)) n++
  for (const e of board.events || []) if (mine(e)) n++
  for (const c of board.chat || []) if (mine(c)) n++
  return n
}

/** Green Member star needs 10 posts or activities. Admin and Advisor always show their star. */
export function hasRoleStar(board: Workspace, userId: string | undefined, name?: string): boolean {
  const role = roleOf(board, userId)
  if (role !== 'member') return true
  return activityCountOf(board, userId, name) >= 10
}

export const PRIORITY_LABEL: Record<AnnPriority, string> = {
  normal: 'NORMAL',
  important: 'IMPORTANT',
  urgent: 'URGENT',
}

export function uid() {
  return Math.random().toString(36).slice(2, 10)
}

/** Name prefix for automated test/bot sessions on the board. */
export const TEST_BOT_PREFIX = 'System test build'

/** True for test/bot accounts, so people can tell them apart from real users. */
export function isTestBot(name: string) {
  const n = (name || '').trim().toLowerCase()
  return n.startsWith('system test') || n.startsWith('system-test') || n.startsWith('systemtest')
}

/** What a test/bot account does, shown under its name. */
export const TEST_BOT_ROLE = '🤖 ระบบทดสอบอัตโนมัติ (System test build) · ไม่ใช่ผู้ใช้จริง ใช้ตรวจสอบหน้าตาและระบบของเว็บ'

export function todayStr() {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function dateStr(v: Date) {
  const m = String(v.getMonth() + 1).padStart(2, '0')
  const day = String(v.getDate()).padStart(2, '0')
  return `${v.getFullYear()}-${m}-${day}`
}

/** Done by this user: new per-user list, or the old single doneBy name. */
export function isHwDoneBy(h: Homework, me: string, userId: string) {
  const list = h.completedBy || []
  if (userId && list.includes(userId)) return true
  if (list.includes(me)) return true
  return Boolean(h.done && h.doneBy && h.doneBy === me && list.length === 0)
}

/** True when anyone has marked the homework as done. */
export function isHwDone(h: Homework) {
  return Boolean(h.done) || (h.completedBy || []).length > 0
}

/** End of the due day, local time. Empty due = no deadline. */
export function deadlineOf(due: string) {
  if (!due) return 0
  const d = new Date(due + 'T23:59:59')
  return isNaN(d.getTime()) ? 0 : d.getTime()
}

export function hwStatus(h: Homework, now = Date.now()): HwStatus {
  if (h.done) return 'done'
  if (h.burningAt) return 'burning'
  const end = deadlineOf(h.due)
  if (!end) return 'active'
  if (now > end) return 'overdue'
  if (end - now < 2 * 86400_000) return 'soon'
  return 'active'
}

export function formatDue(due: string) {
  if (!due) return 'NO DATE'
  const d = new Date(due + 'T00:00:00')
  if (isNaN(d.getTime())) return 'NO DATE'
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase()
}

export function relTime(ts: number) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d}d ago`
  return new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

/** Last time this person was seen online (from the board member record). */
export function lastSeenOf(board: Workspace, name: string, userId?: string) {
  const list = board.members || []
  const key = name.trim().toLowerCase()
  const hit =
    (userId && list.find((m) => m && m.id === userId)) ||
    list.find((m) => m && m.name === name) ||
    (key ? list.find((m) => m && m.name.trim().toLowerCase() === key) : undefined)
  return hit?.lastSeen || 0
}

/** How a person wants their status shown (default: normal online/offline). */
export function statusModeOf(board: Workspace, name: string, userId?: string): StatusMode {
  const list = board.members || []
  const key = name.trim().toLowerCase()
  const hit =
    (userId && list.find((m) => m && m.id === userId)) ||
    list.find((m) => m && m.name === name) ||
    (key ? list.find((m) => m && m.name.trim().toLowerCase() === key) : undefined)
  const mode = hit?.statusMode
  return mode === 'dnd' || mode === 'hidden' ? mode : 'online'
}

/** Accepted alternate-ID link of a person. Null when not linked. */
export function idLinkOf(
  board: Workspace,
  userId?: string,
): { link: IdLink; otherId: string; otherIsAlt: boolean } | null {
  if (!userId) return null
  const link = (board.idLinks || []).find((l) => l && (l.a === userId || l.b === userId))
  if (!link) return null
  if (link.a === userId) return { link, otherId: link.b, otherIsAlt: true }
  return { link, otherId: link.a, otherIsAlt: false }
}

/** Current name of a person on this board by user id. */
export function nameOfId(board: Workspace, id: string, live?: Member[]): string {
  if (!id) return ''
  const l = (live || []).find((m) => m && m.id === id)
  if (l) return l.name
  const s = (board.members || []).find((m) => m && m.id === id)
  if (s) return s.name
  const p = Object.values(board.profiles || {}).find((v) => v && v.userId === id)
  return p?.name || ''
}

/** Status line for a person: online/offline text, “ห้ามรบกวน”, or '' when hidden. */
export function presenceText(
  board: Workspace,
  name: string,
  userId: string | undefined,
  online: boolean,
  onlineLabel = 'Online now',
) {
  const mode = statusModeOf(board, name, userId)
  if (mode === 'hidden') return ''
  if (mode === 'dnd') return '🔴 ห้ามรบกวน'
  if (online) return `🟢 ${onlineLabel}`
  const ago = seenAgo(lastSeenOf(board, name, userId))
  return ago ? `⚪ Offline · ออนไลน์ล่าสุด ${ago}` : '⚪ Offline'
}

/** Thai text for how long ago a person was last online. Empty when unknown. */
export function seenAgo(ts?: number) {
  if (!ts) return ''
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (s < 60) return 'เมื่อสักครู่'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} นาทีที่แล้ว`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} วันที่แล้ว`
  return new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
}

export function fullTime(ts: number) {
  return new Date(ts).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function fmtSize(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1048576).toFixed(1)} MB`
}

export function initials(name: string) {
  const p = name.trim().split(/\s+/)
  return ((p[0]?.[0] || '?') + (p[1]?.[0] || '')).toUpperCase()
}
