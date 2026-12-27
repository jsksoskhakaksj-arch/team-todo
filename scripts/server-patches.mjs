// Patch server/index.js at build time so it stays in sync with the client:
// 1. Keep every user id in presence (two devices with the same name stay online).
// 2. Apply a display-name change to posts, comments, chat and profiles,
//    and repair old data when a board loads.
// The script is idempotent: if the file is already patched, it does nothing.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'index.js')
let src = fs.readFileSync(file, 'utf8')
let touched = false

function mustFind(needle, label) {
  if (!src.includes(needle)) throw new Error('server-patches: cannot find ' + label)
}

/* 1. presence: keep one entry per user id, never drop by name. */
if (src.includes('const byName = new Map()')) {
  const from = `  const byName = new Map()
  for (const user of byUser.values()) {
    const key = user.name.trim().toLowerCase() || user.id
    const seen = byName.get(key)
    if (!seen || user.joinedAt < seen.joinedAt) byName.set(key, user)
  }
  return { t: 'presence', members: [...byName.values()].sort((a, b) => a.joinedAt - b.joinedAt) }`
  const to = `  return { t: 'presence', members: [...byUser.values()].sort((a, b) => a.joinedAt - b.joinedAt) }`
  mustFind(from, 'presencePayload block')
  src = src.replace(from, to)
  touched = true
}

/* 2. renameUserName helper, inserted before ensureBoard. */
if (!src.includes('function renameUserName(')) {
  const anchor = 'async function ensureBoard(id) {'
  mustFind(anchor, 'ensureBoard')
  const helper = `// [rename-sync] Keep posts, comments, chat and profiles on the same name when
// a member changes the display name. Items follow the user id first, then an
// old name that no other member uses.
function renameUserName(board, userId, oldNames, newName) {
  const name = str(newName, 40)
  if (!userId || !name) return false
  let changed = false
  const olds = new Set()
  for (const n of oldNames || []) {
    const v = str(n, 40)
    if (v && v !== name) olds.add(v)
  }
  const known = (board.members || []).find((m) => m && m.id === userId)
  if (known) {
    if (known.name && known.name !== name) olds.add(known.name)
    if (known.name !== name) {
      known.name = name
      changed = true
    }
  }
  const profiles = board.profiles || (board.profiles = {})
  // Another member still uses an old name: name-only records are ambiguous,
  // so only records with this user id are updated.
  const shared = (v) => (board.members || []).some((m) => m && m.id !== userId && m.name === v)
  for (const key of Object.keys(profiles)) {
    const p = profiles[key]
    if (!p || typeof p !== 'object') continue
    if (p.userId === userId || key === userId) {
      if (p.name !== name) {
        p.name = name
        changed = true
      }
      if (p.userId !== userId) {
        p.userId = userId
        changed = true
      }
      if (key !== userId) {
        delete profiles[key]
        changed = true
      }
    }
  }
  // Old profiles were stored under the lower-case name with no user id.
  for (const old of [...olds]) {
    const legacyKey = old.toLowerCase()
    const legacy = profiles[legacyKey]
    if (legacy && !legacy.userId && !shared(old)) {
      if (!profiles[userId] && legacyKey !== userId) {
        profiles[userId] = { ...legacy, name, userId }
        changed = true
      }
      if (profiles[userId]) {
        delete profiles[legacyKey]
        changed = true
      }
    }
  }
  if (profiles[userId] && profiles[userId].name !== name) {
    profiles[userId].name = name
    changed = true
  }
  const sharedOld = (v) => olds.has(v) && !shared(v)
  const generic = new Set(['GUEST', 'TEAM', 'SYSTEM', ''])
  const fixItem = (obj) => {
    if (!obj || typeof obj !== 'object') return
    if (typeof obj.author === 'string') {
      if (obj.authorId === userId) {
        if (obj.author !== name) {
          obj.author = name
          changed = true
        }
      } else if (!obj.authorId && sharedOld(obj.author) && !generic.has(obj.author.trim())) {
        obj.author = name
        obj.authorId = userId
        changed = true
      }
    }
    if (typeof obj.to === 'string' && obj.to && sharedOld(obj.to)) {
      obj.to = name
      changed = true
    }
    for (const field of ['doneBy', 'assignee', 'archivedBy']) {
      if (typeof obj[field] === 'string' && obj[field] && sharedOld(obj[field])) {
        obj[field] = name
        changed = true
      }
    }
    if (Array.isArray(obj.completedBy)) {
      for (let i = 0; i < obj.completedBy.length; i++) {
        if (sharedOld(obj.completedBy[i])) {
          obj.completedBy[i] = name
          changed = true
        }
      }
    }
    if (Array.isArray(obj.likes)) {
      for (let i = 0; i < obj.likes.length; i++) {
        if (sharedOld(obj.likes[i])) {
          obj.likes[i] = name
          changed = true
        }
      }
    }
    if (obj.reactions && typeof obj.reactions === 'object') {
      for (const emoji of Object.keys(obj.reactions)) {
        const list = obj.reactions[emoji]
        if (!Array.isArray(list)) continue
        for (let i = 0; i < list.length; i++) {
          if (sharedOld(list[i])) {
            list[i] = name
            changed = true
          }
        }
      }
    }
    for (const c of obj.comments || []) fixItem(c)
    if (obj.data && typeof obj.data === 'object') fixItem(obj.data)
  }
  for (const k of ['homework', 'announcements', 'posts', 'events', 'files', 'chat', 'archive']) {
    for (const item of board[k] || []) fixItem(item)
  }
  return changed
}

`
  src = src.replace(anchor, helper + anchor)
  touched = true
}

/* 3. join: call renameUserName when the member name changes, and repair
   old data saved by builds that did not rename content. */
if (!src.includes('renameUserName(board, ws.user.id')) {
  const from = `        if (known.name !== name) {
          known.name = name
          known.lastSeen = Date.now()
          changed = true
        }`
  const to = `        const own = board.profiles && board.profiles[ws.user.id]
        if (known.name !== name) {
          if (renameUserName(board, ws.user.id, [known.name, own && own.name], name)) changed = true
          known.name = name
          known.lastSeen = Date.now()
          changed = true
        } else if (own && own.name && own.name !== known.name) {
          if (renameUserName(board, ws.user.id, [own.name], known.name)) changed = true
        }`
  mustFind(from, 'join rename block')
  src = src.replace(from, to)
  touched = true
}

/* 4. drop the legacy name-keyed profile copy after it is copied to the user id. */
if (!src.includes('delete board.profiles[legacyKey]')) {
  const from = `      if (ws.user.id && legacy && !legacy.userId && !board.profiles[ws.user.id]) {
        board.profiles[ws.user.id] = { ...legacy, name, userId: ws.user.id }
        changed = true
      }`
  const to = `      if (ws.user.id && legacy && !legacy.userId && legacyKey !== ws.user.id) {
        if (!board.profiles[ws.user.id]) {
          board.profiles[ws.user.id] = { ...legacy, name, userId: ws.user.id }
        }
        delete board.profiles[legacyKey]
        changed = true
      }`
  mustFind(from, 'legacy profile copy block')
  src = src.replace(from, to)
  touched = true
}

/* 5. harmonize names when a board loads: a member record holds the current
   name, older posts and profiles may still carry the name from before. */
if (!src.includes('function harmonizeBoardNames(')) {
  const anchor = 'async function ensureBoard(id) {'
  mustFind(anchor, 'ensureBoard')
  const helper = `// [rename-sync] Bring old posts and profiles in line with each member name.\nfunction harmonizeBoardNames(board) {\n  let changed = false\n  for (const m of board.members || []) {\n    if (!m || !m.id || !m.name) continue\n    const p = board.profiles && board.profiles[m.id]\n    if (p && p.name && p.name !== m.name) {\n      if (renameUserName(board, m.id, [p.name], m.name)) changed = true\n    }\n  }\n  return changed\n}\n\n`
  src = src.replace(anchor, helper + anchor)
  const line = 'if (migrateLegacyBots(boards[id])) persist(id)'
  const next = line + '\n    if (harmonizeBoardNames(boards[id])) persist(id)'
  if (!src.includes('harmonizeBoardNames(boards[id])')) {
    mustFind(line, 'ensureBoard migrate line')
    src = src.split(line).join(next)
  }
  touched = true
}

/* 6. Announcement comments use the same fields as post comments:
   text, image, and parent (for replies). */
if (!src.includes('if (!a || (!text && !image)) return false')) {
  const from = `    case 'ann.comment': {
      const a = find('announcements', d.id)
      const text = str(d.text, 600)
      if (!a || !text) return false
      a.comments = a.comments || []
      a.comments.push({ id: uid(), author: me, authorId: meId, text, createdAt: Date.now() })
      return true
    }`
  const to = `    case 'ann.comment': {
      const a = find('announcements', d.id)
      const text = str(d.text, 600)
      const image = mediaUrl(d.image)
      if (!a || (!text && !image)) return false
      a.comments = a.comments || []
      a.comments.push({
        id: uid(),
        author: me,
        authorId: meId,
        text,
        image,
        parent: str(d.parent, 12),
        createdAt: Date.now(),
      })
      return true
    }`
  mustFind(from, 'ann.comment block')
  src = src.replace(from, to)
  touched = true
}

/* 7. Remember when each person was last online. Save lastSeen on the board
   member record on join and when the last tab closes, and send it out. */
if (!src.includes('[last-seen]')) {
  const joinAnchor = `      ws.user.no = known.no`
  mustFind(joinAnchor, 'join user.no line')
  src = src.replace(
    joinAnchor,
    `      // [last-seen] Remember this visit for the profile and chat status.
      if (!known.lastSeen || Date.now() - known.lastSeen > 30_000) {
        known.lastSeen = Date.now()
        changed = true
      }
` + joinAnchor,
  )
  const from = `  ws.on('close', () => {
    if (boardId) {
      roomOf(boardId).delete(ws)
      broadcast(boardId, presencePayload(boardId))
    }
  })`
  const to = `  ws.on('close', () => {
    if (!boardId) return
    const room = roomOf(boardId)
    room.delete(ws)
    broadcast(boardId, presencePayload(boardId))
    // [last-seen] Last tab of this person closed: save when they were active.
    const closedId = ws.user && ws.user.id
    if (!closedId) return
    for (const u of room.values()) if (u.id === closedId) return
    const seenAt = ws.lastSeen || Date.now()
    ensureBoard(boardId)
      .then((board) => {
        const known = (board.members || []).find((m) => m && m.id === closedId)
        if (known && seenAt > (known.lastSeen || 0)) {
          known.lastSeen = seenAt
          persist(boardId)
          broadcast(boardId, { t: 'state', board })
        }
      })
      .catch((err) => console.error(err.message))
  })`
  mustFind(from, 'ws close block')
  src = src.replace(from, to)
  touched = true
}

/* 8. Presence mode: each member chooses how their status is shown:
   normal (online + last seen), do not disturb, or hidden. */
if (!src.includes('[presence-mode]')) {
  const from = `        privacy: {
          showPosts: 'showPosts' in d ? !!d.showPosts : prev.privacy ? prev.privacy.showPosts !== false : true,
        },
        updatedAt: Date.now(),
      }
      return true
    }`
  const to = `        privacy: {
          showPosts: 'showPosts' in d ? !!d.showPosts : prev.privacy ? prev.privacy.showPosts !== false : true,
        },
        updatedAt: Date.now(),
      }
      // [presence-mode] Save how this person wants their status shown.
      const member = (board.members || []).find((m) => m && m.id === meId)
      if (member) {
        const wanted =
          d.statusMode === 'dnd' || d.statusMode === 'hidden'
            ? d.statusMode
            : d.statusMode === 'online'
              ? 'online'
              : member.statusMode || 'online'
        if (member.statusMode !== wanted) member.statusMode = wanted
      }
      return true
    }`
  mustFind(from, 'profile.update block')
  src = src.replace(from, to)
  touched = true
}

/* 9. Alternate ID link: a person sends a request to another user id, and that
   other id accepts. Everyone then sees that both ids are the same person.
   One alternate ID per person. */
if (!src.includes('[id-links]')) {
  const normFrom = `    ownerId: typeof b.ownerId === 'string' ? b.ownerId : '',
    members: Array.isArray(b.members) ? b.members.filter((m) => m && m.id).slice(0, 300) : [],
  }
}`
  const normTo = `    ownerId: typeof b.ownerId === 'string' ? b.ownerId : '',
    members: Array.isArray(b.members) ? b.members.filter((m) => m && m.id).slice(0, 300) : [],
    // [id-links] Alternate ID links and open requests.
    idLinks: Array.isArray(b.idLinks) ? b.idLinks.filter((l) => l && l.id && l.a && l.b).slice(-100) : [],
    idLinkRequests: Array.isArray(b.idLinkRequests)
      ? b.idLinkRequests.filter((r) => r && r.id && r.fromId && r.toId).slice(-50)
      : [],
  }
}`
  mustFind(normFrom, 'normalize members block')
  src = src.replace(normFrom, normTo)
  const opAnchor = `    case 'archive.delete': {
      board.archive = board.archive.filter((x) => x.id !== d.id)
      return true
    }`
  mustFind(opAnchor, 'archive.delete block')
  const ops = opAnchor + `

    // [id-links] Alternate ID: send a request to another id, and that id accepts.
    case 'idlink.request': {
      if (!meId) return false
      const targetId = str(d.to, 40)
      if (!targetId || targetId === meId) return false
      const links = Array.isArray(board.idLinks) ? board.idLinks : []
      const requests = Array.isArray(board.idLinkRequests) ? board.idLinkRequests : []
      const target = (board.members || []).find((m) => m && m.id === targetId)
      if (!target) return false
      if (links.some((l) => l && (l.a === meId || l.b === meId || l.a === targetId || l.b === targetId))) {
        return false
      }
      const rest = requests.filter((r) => r && r.fromId !== meId)
      rest.push({
        id: uid(),
        fromId: meId,
        fromName: me,
        toId: targetId,
        toName: target.name,
        createdAt: Date.now(),
      })
      board.idLinks = links
      board.idLinkRequests = rest.slice(-50)
      return true
    }
    case 'idlink.cancel': {
      const requests = Array.isArray(board.idLinkRequests) ? board.idLinkRequests : []
      const next = requests.filter((r) => !(r && r.id === d.id && r.fromId === meId))
      if (next.length === requests.length) return false
      board.idLinkRequests = next
      return true
    }
    case 'idlink.accept': {
      const links = Array.isArray(board.idLinks) ? board.idLinks : []
      const requests = Array.isArray(board.idLinkRequests) ? board.idLinkRequests : []
      const req = requests.find((r) => r && r.id === d.id && r.toId === meId && r.fromId && r.fromId !== meId)
      if (!req) return false
      if (!(board.members || []).some((m) => m && m.id === req.fromId)) return false
      if (links.some((l) => l && (l.a === meId || l.b === meId || l.a === req.fromId || l.b === req.fromId))) {
        return false
      }
      links.push({ id: uid(), a: req.fromId, b: meId, createdAt: Date.now() })
      board.idLinks = links.slice(-100)
      board.idLinkRequests = requests.filter(
        (r) =>
          r &&
          r.id !== req.id &&
          r.fromId !== meId &&
          r.toId !== meId &&
          r.fromId !== req.fromId &&
          r.toId !== req.fromId,
      )
      return true
    }
    case 'idlink.reject': {
      const requests = Array.isArray(board.idLinkRequests) ? board.idLinkRequests : []
      const next = requests.filter((r) => !(r && r.id === d.id && r.toId === meId))
      if (next.length === requests.length) return false
      board.idLinkRequests = next
      return true
    }
    case 'idlink.unlink': {
      const links = Array.isArray(board.idLinks) ? board.idLinks : []
      const next = links.filter((l) => !(l && (l.a === meId || l.b === meId)))
      if (next.length === links.length) return false
      board.idLinks = next
      return true
    }`
  src = src.replace(opAnchor, ops)
  touched = true
}

/* 10. Team AI gateway: free Gemini API endpoint. The key stays on the server
   (GEMINI_API_KEY in Render → Environment), never in the browser. */
if (!src.includes('[team-ai]')) {
  const importAnchor = `import { createPush } from './push.js'`
  mustFind(importAnchor, 'push import')
  src = src.replace(importAnchor, importAnchor + `\nimport { createAi } from './ai.js' // [team-ai]`)
  const appAnchor = `const app = express()\napp.get('/api/health'`
  mustFind(appAnchor, 'express app')
  src = src.replace(
    appAnchor,
    `const app = express()\n// [team-ai] Gemini-powered Team AI routes (/api/ai, /api/ai/status).\ncreateAi({ app, ensureBoard, pool, env: process.env })\napp.get('/api/health'`,
  )
  touched = true
}

if (touched) {
  fs.writeFileSync(file, src)
  console.log('server-patches: server/index.js updated')
} else {
  console.log('server-patches: server/index.js already up to date')
}
