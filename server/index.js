import express from 'express'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const DATA_DIR = path.join(ROOT, 'data')
const FILE = path.join(DATA_DIR, 'boards.json')
const PORT = Number(process.env.PORT) || 3003

fs.mkdirSync(DATA_DIR, { recursive: true })

/** @type {Record<string, any>} */
let boards = {}
try {
  boards = JSON.parse(fs.readFileSync(FILE, 'utf8'))
} catch (err) {
  if (fs.existsSync(FILE)) {
    try {
      fs.renameSync(FILE, FILE + '.corrupt-' + Date.now())
    } catch {}
    console.error('board file could not be read, kept a copy:', err.message)
  }
  boards = {}
}

let saveTimer = null
function writeNow() {
  try {
    const tmp = FILE + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(boards, null, 2))
    fs.renameSync(tmp, FILE)
  } catch (err) {
    console.error('save failed', err)
  }
}
function persist() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(writeNow, 200)
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    writeNow()
    process.exit(0)
  })
}

const PALETTE = ['#e5341f', '#1f7a4d', '#c98a2e', '#2f5fa8', '#8a3fa0', '#0f7c86', '#b23a63']
function colorFor(name) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

const uid = () => crypto.randomUUID().slice(0, 8)

function getBoard(id) {
  if (!boards[id]) {
    boards[id] = { id, name: 'TEAM BOARD', notes: '', tasks: [], createdAt: Date.now() }
  }
  return boards[id]
}

const clean = (s, max = 400) => (typeof s === 'string' ? s.slice(0, max) : '')

function pickPriority(p) {
  return p === 'high' || p === 'medium' || p === 'low' ? p : 'medium'
}

const app = express()
app.use(express.json())
app.get('/api/health', (_req, res) => res.json({ ok: true, boards: Object.keys(boards).length }))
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
  const list = [...roomOf(boardId).values()].sort((a, b) => a.joinedAt - b.joinedAt)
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

function statePayload(boardId) {
  return { t: 'state', board: getBoard(boardId) }
}

wss.on('connection', (ws) => {
  ws.isAlive = true
  ws.on('pong', () => (ws.isAlive = true))

  /** @type {string|null} */
  let boardId = null

  ws.on('message', (raw) => {
    if (raw.length > 100_000) return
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
      getBoard(id)
      send(ws, statePayload(id))
      broadcast(id, presencePayload(id))
      return
    }

    if (!boardId) return
    const board = getBoard(boardId)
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
        persist()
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
        persist()
        broadcast(boardId, { t: 'task.update', id: task.id, patch: p, by: me })
        break
      }
      case 'task.delete': {
        const i = board.tasks.findIndex((x) => x.id === msg.id)
        if (i === -1) return
        board.tasks.splice(i, 1)
        persist()
        broadcast(boardId, { t: 'task.delete', id: msg.id, by: me })
        break
      }
      case 'notes': {
        board.notes = clean(msg.notes, 8000)
        persist()
        broadcast(boardId, { t: 'notes', notes: board.notes }, ws)
        break
      }
      case 'ping':
        send(ws, { t: 'pong' })
        break
    }
  })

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
