import express from 'express'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'
import pg from 'pg'
import { createPush } from './push.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const DATA_DIR = path.join(ROOT, 'data')
const BLOB_DIR = path.join(DATA_DIR, 'blobs')
const FILE = path.join(DATA_DIR, 'boards.json')
// Main link of the app. Old `team` links still work and are copied here once.
const DEFAULT_BOARD = 'bulletin-7f3k9q'
const LEGACY_BOARD = 'team'
const PORT = Number(process.env.PORT) || 3003
const DATABASE_URL = process.env.DATABASE_URL || ''

fs.mkdirSync(BLOB_DIR, { recursive: true })

/* ---------- storage: Postgres when DATABASE_URL is set, JSON file otherwise ---------- */

let pool = null
if (DATABASE_URL) {
  const isLocal = /localhost|127\.0\.0\.1/.test(DATABASE_URL)
  pool = new pg.Pool({
    connectionString: DATABASE_URL,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 5,
  })
  pool.on('error', (err) => console.error('db pool error:', err.message))
  try {
    await pool.query(
      `create table if not exists boards (
         id text primary key,
         data jsonb not null,
         updated_at timestamptz not null default now()
       )`,
    )
    await pool.query(
      `create table if not exists blobs (
         id text primary key,
         board text not null,
         name text not null,
         type text not null,
         data bytea not null,
         created_at timestamptz not null default now()
       )`,
    )
    await pool.query(
      `create table if not exists user_accounts (
         google_uid text primary key,
         user_id text not null,
         email text,
         name text,
         picture text,
         linked_at bigint not null
       )`,
    )
    console.log('storage: postgres')
  } catch (err) {
    console.error('db init failed, falling back to file:', err.message)
    pool = null
  }
} else {
  console.log('storage: json file')
}

const USER_FILE = path.join(DATA_DIR, 'users.json')
/** googleUid -> { googleUid, userId, email, name, picture, linkedAt } */
const userAccounts = {}

// Load saved Google account links into memory.
if (pool) {
  try {
    const res = await pool.query('select * from user_accounts')
    for (const r of res.rows || []) {
      userAccounts[r.google_uid] = {
        googleUid: r.google_uid,
        userId: r.user_id,
        email: r.email || '',
        name: r.name || '',
        picture: r.picture || '',
        linkedAt: Number(r.linked_at) || Date.now(),
      }
    }
  } catch (err) {
    console.error('user accounts load failed:', err.message)
  }
}

// Phone push alerts live in their own store, separate from board data.
const push = createPush({ dataDir: DATA_DIR, pool })

/** boardId -> workspace object */
const boards = {}
const pendingSaves = new Map()
if (!pool) {
  try {
    Object.assign(userAccounts, JSON.parse(fs.readFileSync(USER_FILE, 'utf8')))
  } catch (err) {
    if (fs.existsSync(USER_FILE)) console.error('user file could not be read:', err.message)
  }
}
/** boardId -> Set<timeout> */
const burnTimers = new Map()

if (!pool) {
  try {
    Object.assign(boards, JSON.parse(fs.readFileSync(FILE, 'utf8')))
  } catch (err) {
    if (fs.existsSync(FILE)) console.error('board file could not be read:', err.message)
  }
  for (const id of Object.keys(boards)) {
    boards[id] = normalize({ ...boards[id], id })
  }
}

function writeFileNow() {
  try {
    const tmp = FILE + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(boards))
    fs.renameSync(tmp, FILE)
  } catch (err) {
    console.error('save failed', err.message)
  }
}

async function writeBoardNow(id) {
  const board = boards[id]
  if (!board) return
  try {
    if (pool) {
      await pool.query(
        `insert into boards (id, data, updated_at) values ($1, $2::jsonb, now())
         on conflict (id) do update set data = excluded.data, updated_at = now()`,
        [id, JSON.stringify(board)],
      )
    } else {
      writeFileNow()
    }
  } catch (err) {
    console.error('save failed', err.message)
  }
}

function persist(id) {
  clearTimeout(pendingSaves.get(id))
  pendingSaves.set(
    id,
    setTimeout(() => {
      pendingSaves.delete(id)
      writeBoardNow(id)
    }, 150),
  )
}

/* ---------- workspace model ---------- */

function newBoard(id) {
  return {
    id,
    name: 'TEAM BULLETIN BOARD',
    notes: '',
    homework: [],
    announcements: [],
    posts: [],
    events: [],
    files: [],
    archive: [],
    profiles: {},
    chat: [],
    ownerId: '',
    members: [],
    createdAt: Date.now(),
  }
}

function normalize(b) {
  const base = newBoard(b.id || DEFAULT_BOARD)
  // Old to-do list data becomes homework notes so nothing is lost.
  if (!Array.isArray(b.homework) && Array.isArray(b.tasks)) {
    b.homework = b.tasks.map((t) => ({
      id: t.id,
      title: t.what || 'TASK',
      subject: '',
      desc: '',
      assignee: t.who || '',
      author: t.by || 'TEAM',
      due: /^\d{4}-\d{2}-\d{2}$/.test(t.due || '') ? t.due : '',
      createdAt: t.createdAt || Date.now(),
      done: !!t.done,
    }))
  }
  return {
    ...base,
    ...b,
    notes: typeof b.notes === 'string' ? b.notes.slice(0, 8000) : '',
    name: b.id === DEFAULT_BOARD || b.id === LEGACY_BOARD ? 'TEAM BULLETIN BOARD' : b.name || base.name,
    homework: Array.isArray(b.homework) ? b.homework : [],
    announcements: Array.isArray(b.announcements) ? b.announcements : [],
    posts: Array.isArray(b.posts) ? b.posts : [],
    events: Array.isArray(b.events) ? b.events : [],
    files: Array.isArray(b.files) ? b.files : [],
    archive: Array.isArray(b.archive) ? b.archive : [],
    profiles: b.profiles && typeof b.profiles === 'object' && !Array.isArray(b.profiles) ? b.profiles : {},
    chat: Array.isArray(b.chat) ? b.chat.slice(-500) : [],
    ownerId: typeof b.ownerId === 'string' ? b.ownerId : '',
    members: Array.isArray(b.members) ? b.members.filter((m) => m && m.id).slice(0, 300) : [],
  }
}

async function loadBoardRecord(id) {
  if (boards[id]) return JSON.parse(JSON.stringify(boards[id]))
  if (pool) {
    try {
      const res = await pool.query('select data from boards where id = $1', [id])
      if (res.rows[0]?.data) return res.rows[0].data
    } catch (err) {
      console.error('db read failed:', err.message)
    }
  }
  return null
}

function hasBoardContent(b) {
  if (!b) return false
  return Boolean(
    b.ownerId ||
      (b.notes && String(b.notes).trim()) ||
      ['homework', 'announcements', 'posts', 'events', 'files', 'archive', 'chat'].some(
        (k) => Array.isArray(b[k]) && b[k].length > 0,
      ),
  )
}

/** Old test/bot accounts created before the "System test build" naming rule. */
const LEGACY_BOTS = [
  { id: 'chk00001', oldName: 'Checker', name: 'System test build Checker', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบการส่งข้อความและการแสดงผลแชท · ไม่ใช่ผู้ใช้จริง' },
  { id: 'probe-zz1', oldName: 'presence-probe', name: 'System test build Presence probe', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบจำนวนผู้ใช้ออนไลน์ (Presence) · ไม่ใช่ผู้ใช้จริง' },
  { id: 'probe-team', oldName: 'probe-team', name: 'System test build Team probe', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบห้องออนไลน์ของบอร์ด team · ไม่ใช่ผู้ใช้จริง' },
  { id: 'probe-a1797740637414', oldName: 'ProbeA', name: 'System test build Probe A', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบห้องออนไลน์ (Probe A) · ไม่ใช่ผู้ใช้จริง' },
  { id: 'probe-b1797740637550', oldName: 'ProbeB', name: 'System test build Probe B', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบห้องออนไลน์ (Probe B) · ไม่ใช่ผู้ใช้จริง' },
  { id: 'probe-3k9q', oldName: 'probe-3k9q', name: 'System test build Main probe', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบห้องออนไลน์บอร์ดหลัก · ไม่ใช่ผู้ใช้จริง' },
  { id: 'probe-bulletin-7f3k9q', oldName: 'probe-bulletin-7f3k9q', name: 'System test build Main probe 2', bio: '🤖 ระบบทดสอบอัตโนมัติ · ตรวจสอบห้องออนไลน์บอร์ดหลัก · ไม่ใช่ผู้ใช้จริง' },
]
const LEGACY_BOT_BY_ID = new Map(LEGACY_BOTS.map((b) => [b.id, b]))
const LEGACY_BOT_BY_NAME = new Map(LEGACY_BOTS.map((b) => [b.oldName.toLowerCase(), b]))

// Rename the old test accounts everywhere they appear on a board, so their
// history stays attached and people can tell them apart from real users.
function migrateLegacyBots(board) {
  let changed = false
  const nameFor = (name, id) => {
    if (id && LEGACY_BOT_BY_ID.has(id)) return LEGACY_BOT_BY_ID.get(id).name
    if (!name) return null
    const rule = LEGACY_BOT_BY_NAME.get(String(name).trim().toLowerCase())
    return rule ? rule.name : null
  }
  const fixItem = (obj) => {
    if (!obj || typeof obj !== 'object') return
    if (typeof obj.author === 'string') {
      const next = nameFor(obj.author, obj.authorId)
      if (next && obj.author !== next) {
        obj.author = next
        changed = true
      }
    }
    if (typeof obj.to === 'string' && obj.to) {
      const next = nameFor(obj.to, '')
      if (next && obj.to !== next) {
        obj.to = next
        changed = true
      }
    }
    if (typeof obj.doneBy === 'string' && obj.doneBy) {
      const next = nameFor(obj.doneBy, '')
      if (next && obj.doneBy !== next) {
        obj.doneBy = next
        changed = true
      }
    }
    if (typeof obj.archivedBy === 'string' && obj.archivedBy) {
      const next = nameFor(obj.archivedBy, '')
      if (next && obj.archivedBy !== next) {
        obj.archivedBy = next
        changed = true
      }
    }
    if (Array.isArray(obj.likes)) {
      const next = obj.likes.map((n) => nameFor(n, '') || n)
      if (next.some((n, i) => n !== obj.likes[i])) {
        obj.likes = next
        changed = true
      }
    }
    if (obj.reactions && typeof obj.reactions === 'object') {
      for (const emoji of Object.keys(obj.reactions)) {
        const list = obj.reactions[emoji]
        if (!Array.isArray(list)) continue
        const next = list.map((n) => nameFor(n, '') || n)
        if (next.some((n, i) => n !== list[i])) {
          obj.reactions[emoji] = next
          changed = true
        }
      }
    }
    for (const c of obj.comments || []) fixItem(c)
    if (obj.data && typeof obj.data === 'object') fixItem(obj.data)
  }

  const profiles = board.profiles || {}
  for (const m of board.members || []) {
    const rule = m && LEGACY_BOT_BY_ID.get(m.id)
    if (!rule) continue
    if (m.name !== rule.name) {
      m.name = rule.name
      changed = true
    }
    // Give every renamed test account a profile that says what it checks.
    if (!profiles[m.id]) {
      profiles[m.id] = {
        name: rule.name,
        userId: m.id,
        bio: rule.bio,
        avatar: '',
        color: m.color || colorFor(rule.name),
        privacy: { showPosts: true },
        updatedAt: Date.now(),
      }
      changed = true
    }
  }
  for (const key of Object.keys(profiles)) {
    const p = profiles[key]
    if (!p || typeof p !== 'object') continue
    const rule = (p.userId && LEGACY_BOT_BY_ID.get(p.userId)) || LEGACY_BOT_BY_NAME.get(String(key).trim().toLowerCase())
    if (!rule) continue
    if (p.name !== rule.name) {
      p.name = rule.name
      changed = true
    }
    if (p.bio !== rule.bio) {
      p.bio = rule.bio
      changed = true
    }
    if (p.userId && key !== p.userId) {
      profiles[p.userId] = p
      delete profiles[key]
      changed = true
    }
  }
  for (const k of ['homework', 'announcements', 'posts', 'events', 'files', 'chat', 'archive']) {
    for (const item of board[k] || []) fixItem(item)
  }
  return changed
}

// One pass at start so stored boards (Postgres or JSON file) are renamed
// before anyone opens them. Later loads also check, in case a board is added.
async function migrateStoredBoards() {
  if (!pool) {
    let dirty = false
    for (const id of Object.keys(boards)) if (migrateLegacyBots(boards[id])) dirty = true
    if (dirty) writeFileNow()
    return
  }
  try {
    const res = await pool.query('select id, data from boards')
    for (const row of res.rows) {
      if (!row || !row.data) continue
      const board = JSON.parse(JSON.stringify(row.data))
      if (!migrateLegacyBots(board)) continue
      await pool.query('update boards set data = $1::jsonb, updated_at = now() where id = $2', [
        JSON.stringify(board),
        row.id,
      ])
      console.log('legacy bot names updated on board', row.id)
    }
  } catch (err) {
    console.error('bot rename migration failed:', err.message)
  }
}

async function ensureBoard(id) {
  if (boards[id]) {
    if (!Array.isArray(boards[id].homework) || typeof boards[id].notes !== 'string') {
      boards[id] = normalize({ ...boards[id], id })
      persist(id)
    }
    if (migrateLegacyBots(boards[id])) persist(id)
    return boards[id]
  }
  const stored = await loadBoardRecord(id)
  if (stored) {
    boards[id] = normalize({ ...stored, id })
    if (boards[id].homework.length && !Array.isArray(stored.homework)) persist(id)
    if (migrateLegacyBots(boards[id])) persist(id)
    return boards[id]
  }
  // The old main board (`team`) moves to the new main link, so its data and
  // owner stay with us. The old link keeps working as a copy.
  if (id === DEFAULT_BOARD) {
    const legacy = await loadBoardRecord(LEGACY_BOARD)
    if (hasBoardContent(legacy)) {
      boards[id] = normalize({ ...legacy, id })
      persist(id)
      if (migrateLegacyBots(boards[id])) persist(id)
      return boards[id]
    }
  }
  boards[id] = newBoard(id)
  return boards[id]
}

async function flushAll() {
  const ids = new Set([...pendingSaves.keys(), ...(pool ? [] : Object.keys(boards))])
  for (const id of pendingSaves.keys()) clearTimeout(pendingSaves.get(id))
  pendingSaves.clear()
  for (const id of ids) await writeBoardNow(id)
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => flushAll().finally(() => process.exit(0)))
}

/* ---------- user accounts (Google links) ---------- */

async function persistUserAccount(acc) {
  if (!acc) return
  userAccounts[acc.googleUid] = acc
  try {
    if (pool) {
      await pool.query(
        `insert into user_accounts (google_uid, user_id, email, name, picture, linked_at)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (google_uid) do update set
           user_id = excluded.user_id,
           email = excluded.email,
           name = excluded.name,
           picture = excluded.picture,
           linked_at = excluded.linked_at`,
        [acc.googleUid, acc.userId, acc.email || null, acc.name || null, acc.picture || null, acc.linkedAt || Date.now()],
      )
    } else {
      fs.writeFileSync(USER_FILE, JSON.stringify(userAccounts, null, 2))
    }
  } catch (err) {
    console.error('save user account failed:', err.message)
  }
}

async function verifyGoogleIdToken(idToken) {
  const res = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken))
  if (!res.ok) throw new Error('invalid google token')
  const info = await res.json()
  if (!info || !info.sub) throw new Error('invalid google token')
  const clientId = process.env.GOOGLE_CLIENT_ID || ''
  if (clientId && info.aud !== clientId) throw new Error('google client mismatch')
  if (info.exp && Number(info.exp) * 1000 < Date.now() - 60_000) throw new Error('google token expired')
  return {
    uid: info.sub,
    email: info.email || '',
    name: info.name || '',
    picture: info.picture || '',
  }
}

/* ---------- helpers ---------- */

const PALETTE = ['#e5484d', '#2f9e6e', '#d98a1f', '#3b6fd4', '#9b59d0', '#0f8b94', '#d24b86']
function colorFor(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

const uid = () => crypto.randomUUID().slice(0, 8)
const str = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const dateStr = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '')
const fileUrl = (v) => (typeof v === 'string' && v.startsWith('/api/file/') ? v.slice(0, 200) : '')
// Images may be uploaded files or GIF/image links (https only).
const mediaUrl = (v) => {
  if (typeof v !== 'string') return ''
  if (v.startsWith('/api/file/')) return v.slice(0, 200)
  if (v.length <= 400 && /^https:\/\/[^\s"'<>]+$/i.test(v)) return v
  return ''
}
const attachmentList = (v) =>
  Array.isArray(v)
    ? v
        .slice(0, 6)
        .map((f) => ({
          url: fileUrl(f && f.url),
          name: str(f && f.name, 160) || 'file',
          size: Number(f && f.size) || 0,
          type: str(f && f.type, 80) || 'application/octet-stream',
        }))
        .filter((f) => f.url)
    : []
const pick = (p, list, fallback) => (list.includes(p) ? p : fallback)
const REACTIONS = ['👍', '❤️', '🔥', '😂', '🎉']

function archiveItem(board, kind, item, reason) {
  board.archive.unshift({
    id: uid(),
    kind,
    title: item.title || str(item.text, 80) || 'UNTITLED',
    data: item,
    reason,
    archivedAt: Date.now(),
    archivedBy: item.author || '',
  })
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function burnHomework(board, item, me) {
  if (!item || item.burningAt) return false
  item.burningAt = Date.now()
  item.burnBy = me
  const boardId = board.id
  const timer = setTimeout(() => {
    const live = boards[boardId]
    if (!live) return
    const i = live.homework.findIndex((h) => h.id === item.id)
    if (i === -1) return
    const [gone] = live.homework.splice(i, 1)
    archiveItem(live, 'homework', gone, 'burned')
    persist(boardId)
    broadcast(boardId, { t: 'state', board: live })
  }, 6500)
  if (!burnTimers.has(boardId)) burnTimers.set(boardId, new Set())
  burnTimers.get(boardId).add(timer)
  return true
}

/* ---------- operations ---------- */

function applyOp(board, user, kind, d) {
  d = d && typeof d === 'object' ? d : {}
  const me = (user && user.name) || 'GUEST'
  const meId = (user && user.id) || ''
  const list = (k) => board[k]
  const find = (k, id) => list(k).find((x) => x.id === id)
  // Only the owner may change or remove their own posts. Older items without
  // an authorId fall back to the author name.
  const owns = (item) => !!item && (item.authorId ? item.authorId === meId : item.author === me)
  // The person who opened the board link first owns the link. Only that person may pin.
  const isOwner = !!meId && board.ownerId === meId

  switch (kind) {
    case 'notes.update': {
      const next = str(d.notes, 8000)
      if (board.notes === next) return false
      board.notes = next
      return true
    }
    case 'hw.add': {
      const title = str(d.title, 120)
      if (!title) return false
      list('homework').push({
        id: uid(),
        title,
        subject: str(d.subject, 40),
        desc: str(d.desc, 600),
        assignee: str(d.assignee, 40),
        author: me,
        authorId: meId,
        due: dateStr(d.due),
        createdAt: Date.now(),
        done: false,
      })
      return true
    }
    case 'hw.update': {
      const h = find('homework', d.id)
      if (!h) return false
      // Anyone may tick homework done; only the owner may edit the rest.
      const otherKeys = Object.keys(d).filter((k) => k !== 'id' && k !== 'done')
      if (otherKeys.length > 0 && !owns(h)) return false
      if ('title' in d) h.title = str(d.title, 120) || h.title
      if ('subject' in d) h.subject = str(d.subject, 40)
      if ('desc' in d) h.desc = str(d.desc, 600)
      if ('assignee' in d) h.assignee = str(d.assignee, 40)
      if ('due' in d) h.due = dateStr(d.due)
      if ('done' in d) {
        h.done = !!d.done
        h.doneBy = h.done ? me : ''
      }
      h.updatedAt = Date.now()
      return true
    }
    case 'hw.complete': {
      // Each member can mark a homework as done for themselves.
      const h = find('homework', d.id)
      if (!h) return false
      h.completedBy = Array.isArray(h.completedBy) ? h.completedBy : []
      h.completedAt = h.completedAt && typeof h.completedAt === 'object' ? h.completedAt : {}
      const key = meId || me
      if (h.completedBy.includes(key)) {
        h.completedBy = h.completedBy.filter((x) => x !== key)
        delete h.completedAt[key]
      } else {
        h.completedBy.push(key)
        h.completedAt[key] = Date.now()
      }
      return true
    }
    case 'hw.delete': {
      const i = board.homework.findIndex((x) => x.id === d.id)
      if (i === -1 || !owns(board.homework[i])) return false
      board.homework.splice(i, 1)
      return true
    }
    case 'hw.burn': {
      const h = find('homework', d.id)
      if (!h || h.done) return false
      return burnHomework(board, h, me)
    }
    case 'hw.archive': {
      const i = board.homework.findIndex((x) => x.id === d.id)
      if (i === -1 || !owns(board.homework[i])) return false
      const [h] = board.homework.splice(i, 1)
      archiveItem(board, 'homework', h, 'manual')
      return true
    }
    case 'hw.restore': {
      const a = board.archive.find((x) => x.id === d.id)
      if (!a || a.kind !== 'homework') return false
      board.archive = board.archive.filter((x) => x.id !== a.id)
      const h = { ...a.data, burningAt: undefined }
      const today = new Date().toISOString().slice(0, 10)
      if (!h.due || h.due < today) h.due = addDays(today, 3)
      delete h.burningAt
      h.done = false
      board.homework.push(h)
      return true
    }

    case 'ann.add': {
      const title = str(d.title, 140)
      if (!title) return false
      list('announcements').unshift({
        id: uid(),
        title,
        desc: str(d.desc, 2000),
        author: me,
        authorId: meId,
        priority: pick(d.priority, ['normal', 'important', 'urgent'], 'normal'),
        pinned: false,
        image: mediaUrl(d.image),
        createdAt: Date.now(),
        comments: [],
        reactions: {},
      })
      return true
    }
    case 'ann.update': {
      const a = find('announcements', d.id)
      if (!a) return false
      // Only the link owner can pin. Other changes belong to the author.
      const other = Object.keys(d).filter((k) => k !== 'id' && k !== 'pinned')
      if ('pinned' in d) {
        if (!isOwner) return false
        a.pinned = !!d.pinned
      }
      if (other.length > 0) {
        if (!owns(a)) return false
        if ('title' in d) a.title = str(d.title, 140) || a.title
        if ('desc' in d) a.desc = str(d.desc, 2000)
        if ('priority' in d) a.priority = pick(d.priority, ['normal', 'important', 'urgent'], a.priority)
      }
      return true
    }
    case 'ann.delete': {
      const a = find('announcements', d.id)
      if (!a || !owns(a)) return false
      board.announcements = board.announcements.filter((x) => x.id !== d.id)
      return true
    }
    case 'ann.archive': {
      const i = board.announcements.findIndex((x) => x.id === d.id)
      if (i === -1 || !owns(board.announcements[i])) return false
      const [a] = board.announcements.splice(i, 1)
      archiveItem(board, 'announcement', a, 'manual')
      return true
    }
    case 'ann.react': {
      const a = find('announcements', d.id)
      if (!a || !REACTIONS.includes(d.emoji)) return false
      const who = a.reactions?.[d.emoji] || []
      const next = who.includes(me) ? who.filter((n) => n !== me) : [...who, me]
      a.reactions = { ...(a.reactions || {}), [d.emoji]: next }
      return true
    }
    case 'ann.comment': {
      const a = find('announcements', d.id)
      const text = str(d.text, 600)
      if (!a || !text) return false
      a.comments = a.comments || []
      a.comments.push({ id: uid(), author: me, authorId: meId, text, createdAt: Date.now() })
      return true
    }

    case 'post.add': {
      const text = str(d.text, 1200)
      const image = mediaUrl(d.image)
      const files = attachmentList(d.files)
      if (!text && !image && files.length === 0) return false
      list('posts').unshift({
        id: uid(),
        author: me,
        authorId: meId,
        text,
        cat: pick(d.cat, ['work', 'fun'], 'fun'),
        image,
        files,
        createdAt: Date.now(),
        pinned: false,
        likes: [],
        comments: [],
      })
      return true
    }
    case 'post.update': {
      const p = find('posts', d.id)
      if (!p) return false
      // Only the link owner can pin or unpin any post.
      const other = Object.keys(d).filter((k) => k !== 'id' && k !== 'pinned')
      if ('pinned' in d) {
        if (!isOwner) return false
        p.pinned = !!d.pinned
      }
      if (other.length > 0) {
        if (!owns(p)) return false
        if ('text' in d) p.text = str(d.text, 1200)
        if ('cat' in d) p.cat = pick(d.cat, ['work', 'fun'], p.cat || 'fun')
        p.editedAt = Date.now()
      }
      return true
    }
    case 'post.like': {
      const p = find('posts', d.id)
      if (!p) return false
      p.likes = p.likes || []
      p.likes = p.likes.includes(me) ? p.likes.filter((n) => n !== me) : [...p.likes, me]
      return true
    }
    case 'post.comment': {
      const p = find('posts', d.id)
      const text = str(d.text, 600)
      const image = mediaUrl(d.image)
      if (!p || (!text && !image)) return false
      p.comments = p.comments || []
      p.comments.push({
        id: uid(),
        author: me,
        authorId: meId,
        text,
        image,
        parent: str(d.parent, 12),
        createdAt: Date.now(),
      })
      return true
    }
    case 'post.delete': {
      const p = find('posts', d.id)
      if (!p || !owns(p)) return false
      board.posts = board.posts.filter((x) => x.id !== d.id)
      return true
    }
    case 'post.archive': {
      const i = board.posts.findIndex((x) => x.id === d.id)
      if (i === -1 || !owns(board.posts[i])) return false
      const [p] = board.posts.splice(i, 1)
      archiveItem(board, 'post', p, 'manual')
      return true
    }

    case 'event.add': {
      const title = str(d.title, 120)
      const date = dateStr(d.date)
      if (!title || !date) return false
      list('events').push({
        id: uid(),
        title,
        date,
        time: str(d.time, 5),
        desc: str(d.desc, 400),
        author: me,
        authorId: meId,
        createdAt: Date.now(),
      })
      return true
    }
    case 'event.delete': {
      const e = find('events', d.id)
      if (!e || !owns(e)) return false
      board.events = board.events.filter((x) => x.id !== d.id)
      return true
    }

    case 'file.add': {
      const url = fileUrl(d.url)
      if (!url) return false
      list('files').unshift({
        id: uid(),
        name: str(d.name, 160) || 'file',
        url,
        size: Number(d.size) || 0,
        type: str(d.type, 80),
        folder: str(d.folder, 40) || 'GENERAL',
        author: me,
        authorId: meId,
        createdAt: Date.now(),
      })
      return true
    }
    case 'file.update': {
      const f = find('files', d.id)
      if (!f || !owns(f)) return false
      if ('folder' in d) f.folder = str(d.folder, 40) || 'GENERAL'
      if ('name' in d) f.name = str(d.name, 160) || f.name
      return true
    }
    case 'file.delete': {
      const f = find('files', d.id)
      if (!f || !owns(f)) return false
      board.files = board.files.filter((x) => x.id !== d.id)
      return true
    }

    case 'profile.update': {
      // A user can only change their own profile. Each account has its own
      // record, keyed by user id, so two people with the same name stay apart.
      const key = meId || me.toLowerCase()
      const prev = board.profiles[key] || board.profiles[me.toLowerCase()] || {}
      const avatar = 'avatar' in d ? mediaUrl(d.avatar) : prev.avatar || ''
      board.profiles[key] = {
        name: me,
        userId: meId,
        bio: 'bio' in d ? str(d.bio, 300) : prev.bio || '',
        avatar,
        color: 'color' in d ? pick(d.color, PALETTE, prev.color || colorFor(me)) : prev.color || colorFor(me),
        no: (board.members || []).find((m) => m.id === meId)?.no || prev.no,
        privacy: {
          showPosts: 'showPosts' in d ? !!d.showPosts : prev.privacy ? prev.privacy.showPosts !== false : true,
        },
        updatedAt: Date.now(),
      }
      return true
    }

    case 'chat.send': {
      const text = str(d.text, 800)
      const image = mediaUrl(d.image)
      const files = attachmentList(d.files)
      const voice = attachmentList(d.audio ? [d.audio] : [])[0] || null
      const audio = voice && voice.type.startsWith('audio/') ? voice : null
      if (!text && !image && files.length === 0 && !audio) return false
      const to = str(d.to, 40)
      // A reply only points at a message that still exists on this board.
      const replyId = str(d.replyTo, 12)
      const replyTo = replyId && (board.chat || []).some((x) => x.id === replyId) ? replyId : ''
      board.chat = board.chat || []
      board.chat.push({
        id: uid(),
        author: me,
        authorId: meId,
        to: to === me ? '' : to,
        text,
        image,
        files,
        audio,
        readBy: [],
        replyTo,
        createdAt: Date.now(),
      })
      if (board.chat.length > 500) board.chat = board.chat.slice(-500)
      return true
    }
    case 'chat.read': {
      // Mark incoming messages in this room as read by me. room '' = team room.
      const room = str(d.room, 40)
      let changed = false
      for (const m of board.chat || []) {
        if (!m || owns(m)) continue
        if (!room) {
          if (m.to) continue
        } else if (!((m.author === room && m.to === me) || (m.author === me && m.to === room))) {
          continue
        }
        if (!Array.isArray(m.readBy)) m.readBy = []
        if (!m.readBy.includes(meId)) {
          m.readBy.push(meId)
          changed = true
        }
      }
      return changed
    }
    case 'chat.delete': {
      const m = find('chat', d.id)
      if (!m || !owns(m)) return false
      board.chat = board.chat.filter((x) => x.id !== m.id)
      return true
    }

    case 'archive.delete': {
      board.archive = board.archive.filter((x) => x.id !== d.id)
      return true
    }
    default:
      return false
  }
}

/* ---------- http / websocket ---------- */

const app = express()
app.get('/api/health', (_req, res) =>
  res.json({ ok: true, storage: pool ? 'postgres' : 'file', boards: Object.keys(boards).length }),
)

// Which built bundle is live now. Open pages compare it with their own script
// and show a reload notice after a deploy.
// Expose the Google OAuth client id to the browser.
app.get('/api/auth/config', (_req, res) => {
  res.json({ clientId: process.env.GOOGLE_CLIENT_ID || '' })
})

// Verify a Google ID token and link it to the current anonymous user id.
app.post('/api/auth/google', express.json({ limit: '16kb' }), async (req, res) => {
  const idToken = str(req.body && req.body.idToken, 4000)
  const currentUserId = str(req.body && req.body.currentUserId, 40)
  if (!idToken) return res.status(400).json({ error: 'missing token' })
  try {
    const info = await verifyGoogleIdToken(idToken)
    let acc = userAccounts[info.uid]
    if (!acc) {
      const userId = currentUserId || crypto.randomUUID().slice(0, 8)
      acc = {
        googleUid: info.uid,
        userId,
        email: info.email,
        name: info.name,
        picture: info.picture,
        linkedAt: Date.now(),
      }
      await persistUserAccount(acc)
    } else {
      acc.email = info.email || acc.email
      acc.name = info.name || acc.name
      acc.picture = info.picture || acc.picture
      await persistUserAccount(acc)
    }
    res.json({
      ok: true,
      googleUid: info.uid,
      userId: acc.userId,
      email: acc.email,
      name: acc.name,
      picture: acc.picture,
    })
  } catch (err) {
    res.status(401).json({ error: err.message || 'auth failed' })
  }
})

app.get('/api/version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  try {
    const html = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8')
    const m = /src="(\/assets\/[^"]+\.js)"/.exec(html)
    res.json({ build: m ? m[1] : '' })
  } catch {
    res.json({ build: '' })
  }
})

// The manifest follows the board in the link, so an installed PWA opens the
// same board (and the same online room) it was installed from.
app.get('/manifest.webmanifest', (req, res) => {
  const b = str(req.query.b, 40).replace(/[^a-zA-Z0-9_-]/g, '')
  const built = path.join(ROOT, 'dist', 'manifest.webmanifest')
  const source = path.join(ROOT, 'public', 'manifest.webmanifest')
  let manifest = null
  for (const file of [built, source]) {
    try {
      manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
      break
    } catch {
      
    }
  }
  if (!manifest) manifest = { name: 'Team Bulletin Board', short_name: 'Bulletin', display: 'standalone' }
  manifest.start_url = b ? `/?b=${b}` : '/'
  res.setHeader('Cache-Control', 'no-store')
  res.type('application/manifest+json')
  res.json(manifest)
})

// The person who creates a new link owns it, even if someone else opens the
// link first. The browser calls this before it moves to the new link.
app.post('/api/board-claim', express.json({ limit: '4kb' }), async (req, res) => {
  const id = str(req.body && req.body.b, 40).replace(/[^a-zA-Z0-9_-]/g, '') || ''
  const userId = str(req.body && req.body.userId, 40)
  if (!id || !userId) return res.status(400).json({ error: 'bad request' })
  if (id === DEFAULT_BOARD || id === LEGACY_BOARD) return res.json({ ok: true })
  try {
    const board = await ensureBoard(id)
    if (!board.ownerId) {
      board.ownerId = userId
      persist(id)
      broadcast(id, { t: 'state', board })
    }
    res.json({ ok: true, owner: board.ownerId === userId })
  } catch (err) {
    res.status(500).json({ error: 'claim failed' })
  }
})

// Used by the name screen before a person creates their own separate link.
app.get('/api/board-exists', async (req, res) => {
  const id = str(req.query.b, 40).replace(/[^a-zA-Z0-9_-]/g, '') || ''
  if (!id || id === DEFAULT_BOARD || id === LEGACY_BOARD) return res.json({ exists: true })
  if (boards[id]) return res.json({ exists: true })
  if (pool) {
    try {
      const r = await pool.query('select 1 from boards where id = $1', [id])
      return res.json({ exists: !!r.rows[0] })
    } catch {
      return res.json({ exists: false })
    }
  }
  res.json({ exists: false })
})

// Public key the browser needs to make a push subscription.
app.get('/api/push/key', async (_req, res) => {
  try {
    res.json({ key: await push.publicKey() })
  } catch (err) {
    res.status(500).json({ error: 'push unavailable' })
  }
})

app.post('/api/push/subscribe', express.json({ limit: '32kb' }), async (req, res) => {
  const board = str(req.query.b, 40).replace(/[^a-zA-Z0-9_-]/g, '') || DEFAULT_BOARD
  const ok = await push.subscribe(board, req.body)
  if (!ok) return res.status(400).json({ error: 'bad subscription' })
  res.json({ ok: true })
})

app.post('/api/push/unsubscribe', express.json({ limit: '8kb' }), async (req, res) => {
  const endpoint = req.body && typeof req.body.endpoint === 'string' ? req.body.endpoint : ''
  await push.unsubscribe(endpoint)
  res.json({ ok: true })
})

app.post('/api/upload', express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
  const boardId = str(req.query.b, 40).replace(/[^a-zA-Z0-9_-]/g, '') || DEFAULT_BOARD
  const buf = Buffer.isBuffer(req.body) ? req.body : null
  if (!buf || !buf.length) return res.status(400).json({ error: 'empty file' })
  const name = decodeURIComponent(String(req.headers['x-name'] || 'file')).slice(0, 120)
  let type = String(req.headers['x-type'] || 'application/octet-stream')
  try {
    type = decodeURIComponent(type)
  } catch {}
  type = type.slice(0, 80)
  const id = uid() + Date.now().toString(36)
  try {
    if (pool) {
      await pool.query('insert into blobs (id, board, name, type, data) values ($1, $2, $3, $4, $5)', [
        id,
        boardId,
        name,
        type,
        buf,
      ])
    } else {
      const dir = path.join(BLOB_DIR, boardId)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, id), buf)
      fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify({ name, type }))
    }
    res.json({ url: `/api/file/${boardId}/${id}`, name, size: buf.length, type })
  } catch (err) {
    console.error('upload failed:', err.message)
    res.status(500).json({ error: 'upload failed' })
  }
})

app.get('/api/file/:board/:id', async (req, res) => {
  const b = String(req.params.board).replace(/[^a-zA-Z0-9_-]/g, '')
  const id = String(req.params.id).replace(/[^a-zA-Z0-9]/g, '')
  try {
    if (pool) {
      const r = await pool.query('select name, type, data from blobs where id = $1 and board = $2', [id, b])
      if (!r.rows[0]) return res.status(404).send('not found')
      const buf = r.rows[0].data
      res.setHeader('Content-Type', r.rows[0].type)
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(r.rows[0].name)}"`)
      res.setHeader('Cache-Control', 'public, max-age=31536000')
      res.setHeader('Accept-Ranges', 'bytes')
      // Range support lets audio/video players seek inside a stored file.
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''))
      if (m && Buffer.isBuffer(buf) && buf.length) {
        const len = buf.length
        let start = m[1] ? parseInt(m[1], 10) : 0
        let end = m[2] ? parseInt(m[2], 10) : len - 1
        if (!m[1] && m[2]) {
          start = Math.max(0, len - parseInt(m[2], 10))
          end = len - 1
        }
        if (start > end || start >= len) {
          res.status(416).setHeader('Content-Range', `bytes */${len}`)
          return res.end()
        }
        end = Math.min(end, len - 1)
        res.status(206)
        res.setHeader('Content-Range', `bytes ${start}-${end}/${len}`)
        res.setHeader('Content-Length', String(end - start + 1))
        return res.send(buf.slice(start, end + 1))
      }
      return res.send(buf)
    }
    const file = path.join(BLOB_DIR, b, id)
    if (!fs.existsSync(file)) return res.status(404).send('not found')
    let meta = { name: id, type: 'application/octet-stream' }
    try {
      meta = { ...meta, ...JSON.parse(fs.readFileSync(file + '.json', 'utf8')) }
    } catch {}
    res.setHeader('Content-Type', meta.type)
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(meta.name)}"`)
    res.setHeader('Cache-Control', 'public, max-age=31536000')
    res.setHeader('Accept-Ranges', 'bytes')
    return res.sendFile(file)
  } catch (err) {
    res.status(500).send('error')
  }
})

// Never cache the app shell or built assets, so a new deploy shows at once.
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})
app.use(express.static(path.join(ROOT, 'dist')))

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

const rooms = new Map()
const roomOf = (id) => {
  if (!rooms.has(id)) rooms.set(id, new Map())
  return rooms.get(id)
}

function presencePayload(boardId) {
  // One entry per user id (many tabs share one id), then one entry per name:
  // the browser and the installed app may keep separate storage, so the same
  // person would otherwise show up twice.
  const byUser = new Map()
  for (const user of roomOf(boardId).values()) {
    const seen = byUser.get(user.id)
    if (!seen || user.joinedAt < seen.joinedAt) byUser.set(user.id, user)
  }
  const byName = new Map()
  for (const user of byUser.values()) {
    const key = user.name.trim().toLowerCase() || user.id
    const seen = byName.get(key)
    if (!seen || user.joinedAt < seen.joinedAt) byName.set(key, user)
  }
  return { t: 'presence', members: [...byName.values()].sort((a, b) => a.joinedAt - b.joinedAt) }
}

function broadcast(boardId, msg, except) {
  const data = JSON.stringify(msg)
  for (const ws of roomOf(boardId).keys()) {
    if (ws === except) continue
    if (ws.readyState === 1) ws.send(data)
  }
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg))
}

wss.on('connection', (ws) => {
  ws.isAlive = true
  ws.lastSeen = Date.now()
  ws.on('pong', () => (ws.isAlive = true))
  let boardId = null
  let queue = Promise.resolve()

  ws.on('message', (raw) => {
    if (raw.length > 50_000) return
    queue = queue.then(() => handle(raw)).catch((err) => console.error(err.message))
  })

  async function handle(raw) {
    let msg
    try {
      msg = JSON.parse(String(raw))
    } catch {
      return
    }
    if (!msg || typeof msg.t !== 'string') return
    ws.lastSeen = Date.now()

    if (msg.t === 'join') {
      const id = str(msg.boardId, 40).replace(/[^a-zA-Z0-9_-]/g, '') || DEFAULT_BOARD
      const name = str(msg.name, 40) || 'GUEST'
      if (boardId && boardId !== id) {
        roomOf(boardId).delete(ws)
        broadcast(boardId, presencePayload(boardId))
      }
      boardId = id
      ws.user = { id: str(msg.userId, 40) || uid(), name, color: colorFor(name), joinedAt: Date.now() }
      roomOf(id).set(ws, ws.user)
      const board = await ensureBoard(id)
      let changed = false
      // The first person on a board owns its link. Only the link owner can pin.
      if (!board.ownerId && ws.user.id) {
        board.ownerId = ws.user.id
        changed = true
      }
      // Remember every person who has joined, so Members shows everyone, not only posters.
      if (!Array.isArray(board.members)) board.members = []
      let known = board.members.find((m) => m.id === ws.user.id)
      if (!known) {
        // Each person gets a board number in join order: #0001, #0002, …
        const lastNo = board.members.reduce((max, m) => Math.max(max, Number(m.no) || 0), 0)
        known = { id: ws.user.id, name, color: ws.user.color, joinedAt: Date.now(), lastSeen: Date.now(), no: lastNo + 1 }
        board.members.push(known)
        if (board.members.length > 300) board.members = board.members.slice(-300)
        changed = true
      } else {
        if (!known.no) {
          // Members saved before numbers existed get one in join order.
          known.no = board.members.reduce((max, m) => Math.max(max, Number(m.no) || 0), 0) + 1
          changed = true
        }
        if (known.name !== name) {
          known.name = name
          known.lastSeen = Date.now()
          changed = true
        }
      }
      ws.user.no = known.no
      // Old profiles were stored under the lower-case name. Copy that record
      // into this user's own slot once, so same-name accounts do not share it.
      const legacyKey = name.toLowerCase()
      const legacy = board.profiles && board.profiles[legacyKey]
      if (ws.user.id && legacy && !legacy.userId && !board.profiles[ws.user.id]) {
        board.profiles[ws.user.id] = { ...legacy, name, userId: ws.user.id }
        changed = true
      }
      if (changed) {
        persist(id)
        broadcast(id, { t: 'state', board })
      } else {
        send(ws, { t: 'state', board })
      }
      broadcast(id, presencePayload(id))
      return
    }
    if (!boardId) return

    if (msg.t === 'op') {
      const board = await ensureBoard(boardId)
      const changed = applyOp(board, ws.user || { id: '', name: 'GUEST' }, msg.kind, msg.data)
      if (changed) {
        persist(boardId)
        broadcast(boardId, { t: 'state', board })
        if (msg.kind === 'chat.send' || msg.kind === 'post.add' || msg.kind === 'hw.add') {
          push.notifyActivity(board.id, ws.user, msg.kind, msg.data).catch((err) => console.warn('push error:', err.message))
        }
      }
      return
    }
    if (msg.t === 'ping') send(ws, { t: 'pong' })
  }

  ws.on('close', () => {
    if (boardId) {
      roomOf(boardId).delete(ws)
      broadcast(boardId, presencePayload(boardId))
    }
  })
})

const heartbeat = setInterval(() => {
  const now = Date.now()
  for (const ws of wss.clients) {
    // Browsers answer pong even when the app is frozen. Use the app's own
    // ping too, so a paused PWA or a closed phone drops out of presence.
    if (ws.isAlive === false || now - (ws.lastSeen || 0) > 90_000) {
      ws.terminate()
      continue
    }
    ws.isAlive = false
    ws.ping()
  }
}, 30_000)
wss.on('close', () => clearInterval(heartbeat))

app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const index = path.join(ROOT, 'dist', 'index.html')
  if (fs.existsSync(index)) res.sendFile(index)
  else res.status(404).send('Run "npm run build" first.')
})

await push.init()
await migrateStoredBoards()

server.listen(PORT, '0.0.0.0', () => {
  console.log(`team bulletin server on http://0.0.0.0:${PORT}`)
})
