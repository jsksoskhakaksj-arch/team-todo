import express from 'express'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'
import pg from 'pg'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const DATA_DIR = path.join(ROOT, 'data')
const FILE = path.join(DATA_DIR, 'boards.json')
const PORT = Number(process.env.PORT) || 3003
const DATABASE_URL = process.env.DATABASE_URL || ''

fs.mkdirSync(DATA_DIR, { recursive: true })

/* ---------- storage: Postgres when DATABASE_URL is set, JSON file otherwise ---------- */

const useDb = Boolean(DATABASE_URL)
let pool = null

if (useDb) {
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
    console.log('storage: postgres')
  } catch (err) {
    console.error('db init failed, falling back to file:', err.message)
    pool = null
  }
} else {
  console.log('storage: json file')
}

/** boardId -> board object (in-memory cache of the database rows) */
const boards = {}
const pendingSaves = new Map()

if (!pool) {
  try {
    Object.assign(boards, JSON.parse(fs.readFileSync(FILE, 'utf8')))
  } catch (err) {
    if (fs.existsSync(FILE)) {
      try {
        fs.renameSync(FILE, FILE + '.corrupt-' + Date.now())
      } catch {}
      console.error('board file could not be read, kept a copy:', err.message)
    }
  }
}

function writeFileNow() {
  try {
    const tmp = FILE + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(boards, null, 2))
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
    }, 200),
  )
}

const DEFAULT_NAME = 'TO-DO LIST'

function newBoard(id) {
  return { id, name: DEFAULT_NAME, notes: '', tasks: [], createdAt: Date.now() }
}

/** Load one board from the database on first use. */
async function ensureBoard(id) {
  if (boards[id]) return boards[id]
  if (pool) {
    try {
      const res = await pool.query('select data from boards where id = $1', [id])
      if (res.rows[0]?.data) {
        boards[id] = res.rows[0].data
        if (!boards[id].name || boards[id].name === 'TEAM BOARD') boards[id].name = DEFAULT_NAME
        return boards[id]
      }
    } catch (err) {
      console.error('db read failed:', err.message)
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
  process.on(signal, () => {
    flushAll().finally(() => process.exit(0))
  })
}

/* ---------- helpers ---------- */

const PALETTE = ['#e5341f', '#1f7a4d', '#c98a2e', '#2f5fa8', '#8a3fa0', '#0f7c86', '#b23a63']
function colorFor(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

const uid = () => crypto.randomUUID().slice(0, 8)
const clean = (s, max = 400) => (typeof s === 'string' ? s.slice(0, max) : '')
const pickPriority = (p) => (p === 'high' || p === 'medium' || p === 'low' ? p : 'medium')

/* ---------- http / websocket ---------- */

const app = express()
app.use(express.json())
app.get('/api/health', (_req, res) =>
  res.json({ ok: true, storage: pool ? 'postgres' : 'file', boards: Object.keys(boards).length }),
)
app.use(express.static(path.join(ROOT, 'dist')))

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

/** boardId -> Map<ws, {id,name,color,joinedAt}> */
const rooms = new Map()
const roomOf = (id) => {
  if (!rooms.has(id)) rooms.set(id, new Map())
  return rooms.get(id)
}

function presencePayload(boardId) {
  // One avatar per person, even when they have several tabs open.
  const byUser = new Map()
  for (const user of roomOf(boardId).values()) {
    const seen = byUser.get(user.id)
    if (!seen || user.joinedAt < seen.joinedAt) byUser.set(user.id, user)
  }
  const list = [...byUser.values()].sort((a, b) => a.joinedAt - b.joinedAt)
  return { t: 'presence', members: list }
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
  ws.on('pong', () => (ws.isAlive = true))

  /** @type {string|null} */
  let boardId = null
  let queue = Promise.resolve()

  ws.on('message', (raw) => {
    if (raw.length > 100_000) return
    // Run one message at a time so database reads finish in order.
    queue = queue.then(() => handleMessage(raw)).catch((err) => console.error(err.message))
  })

  async function handleMessage(raw) {
    let msg
    try {
      msg = JSON.parse(String(raw))
    } catch {
      return
    }
    if (!msg || typeof msg.t !== 'string') return

    if (msg.t === 'join') {
      const id = clean(msg.boardId, 40).replace(/[^a-zA-Z0-9_-]/g, '') || 'team'
      const name = clean(msg.name, 40).trim() || 'GUEST'
      if (boardId && boardId !== id) {
        roomOf(boardId).delete(ws)
        broadcast(boardId, presencePayload(boardId))
      }
      boardId = id
      ws.user = { id: clean(msg.userId, 40) || uid(), name, color: colorFor(name), joinedAt: Date.now() }
      roomOf(id).set(ws, ws.user)
      const board = await ensureBoard(id)
      send(ws, { t: 'state', board })
      broadcast(id, presencePayload(id))
      return
    }

    if (!boardId) return
    const board = await ensureBoard(boardId)
    const me = ws.user?.name || 'SOMEONE'

    switch (msg.t) {
      case 'task.add': {
        const t = msg.task || {}
        const task = {
          id: uid(),
          due: clean(t.due, 10),
          priority: pickPriority(t.priority),
          what: clean(t.what, 240) || 'UNTITLED TASK',
          who: clean(t.who, 60),
          inProgress: false,
          done: false,
          createdAt: Date.now(),
          by: me,
        }
        board.tasks.push(task)
        persist(boardId)
        broadcast(boardId, { t: 'task.add', task, by: me })
        break
      }
      case 'task.update': {
        const task = board.tasks.find((x) => x.id === msg.id)
        if (!task) return
        const p = msg.patch || {}
        if ('due' in p) task.due = clean(p.due, 10)
        if ('priority' in p) task.priority = pickPriority(p.priority)
        if ('what' in p) task.what = clean(p.what, 240)
        if ('who' in p) task.who = clean(p.who, 60)
        if ('inProgress' in p) task.inProgress = !!p.inProgress
        if ('done' in p) task.done = !!p.done
        task.updatedAt = Date.now()
        task.updatedBy = me
        persist(boardId)
        broadcast(boardId, { t: 'task.update', id: task.id, patch: p, by: me })
        break
      }
      case 'task.delete': {
        const i = board.tasks.findIndex((x) => x.id === msg.id)
        if (i === -1) return
        board.tasks.splice(i, 1)
        persist(boardId)
        broadcast(boardId, { t: 'task.delete', id: msg.id, by: me })
        break
      }
      case 'task.move': {
        const from = board.tasks.findIndex((x) => x.id === msg.id)
        if (from === -1) return
        const [task] = board.tasks.splice(from, 1)
        const to = Math.max(0, Math.min(board.tasks.length, Number(msg.to) || 0))
        board.tasks.splice(to, 0, task)
        persist(boardId)
        broadcast(boardId, { t: 'state', board })
        break
      }
      case 'notes': {
        board.notes = clean(msg.notes, 8000)
        persist(boardId)
        broadcast(boardId, { t: 'notes', notes: board.notes }, ws)
        break
      }
      case 'rename': {
        const name = clean(msg.name, 60).trim()
        if (!name) return
        board.name = name
        persist(boardId)
        broadcast(boardId, { t: 'rename', name })
        break
      }
      case 'ping':
        send(ws, { t: 'pong' })
        break
    }
  }

  ws.on('close', () => {
    if (boardId) {
      roomOf(boardId).delete(ws)
      broadcast(boardId, presencePayload(boardId))
    }
  })
})

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate()
      continue
    }
    ws.isAlive = false
    ws.ping()
  }
}, 30_000)
wss.on('close', () => clearInterval(heartbeat))

app.get('*', (_req, res) => {
  const index = path.join(ROOT, 'dist', 'index.html')
  if (fs.existsSync(index)) res.sendFile(index)
  else res.status(404).send('Run "npm run build" first.')
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`team todo server on http://0.0.0.0:${PORT}`)
})
