// Patch server/index.js so a person's profile follows them to another board
// link. When the same user id joins a board that has no profile for them yet,
// copy photo, bio, colour, privacy and status mode from their newest profile
// on another board. Activities (posts, homework, files, chat) stay on the old
// board. Idempotent: does nothing when [profile-follow] is already present.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'index.js')
let src = fs.readFileSync(file, 'utf8')

function mustFind(needle, label) {
  if (!src.includes(needle)) throw new Error('profile-follow: cannot find ' + label)
}

if (!src.includes('[profile-follow]')) {
  const anchor = 'async function ensureBoard(id) {'
  mustFind(anchor, 'ensureBoard')
  const helper = `// [profile-follow] Find the newest profile of this user id on another board.
async function otherProfile(boardId, userId) {
  if (!boardId || !userId) return null
  let best = null
  const consider = (b) => {
    if (!b || !b.id || b.id === boardId) return
    const p = b.profiles && b.profiles[userId]
    if (!p || typeof p !== 'object') return
    const at = Number(p.updatedAt) || 0
    const m = (b.members || []).find((x) => x && x.id === userId)
    if (!best || at > best.at) best = { profile: p, statusMode: m && m.statusMode, at }
  }
  if (pool) {
    try {
      const res = await pool.query("select data from boards where data->'profiles' ? $1 limit 50", [userId])
      for (const row of res.rows || []) consider(row.data)
    } catch (err) {
      console.error('profile follow read failed:', err.message)
    }
  }
  for (const id of Object.keys(boards)) consider(boards[id])
  return best
}

// Copy that profile into this board. Keep this board's own number (no).
async function followProfile(boardId, board, userId, name, no) {
  if (!userId || !name || name === 'GUEST' || !board.profiles) return false
  const own = board.profiles[userId]
  if (own && (own.bio || own.avatar)) return false
  const found = await otherProfile(boardId, userId)
  if (!found) return false
  const p = found.profile
  if (!p.bio && !p.avatar && !p.color) return false
  board.profiles[userId] = {
    name,
    userId,
    bio: p.bio || '',
    avatar: p.avatar || '',
    color: p.color || (own && own.color) || colorFor(name),
    no: no || (own && own.no),
    privacy: { showPosts: p.privacy ? p.privacy.showPosts !== false : true },
    updatedAt: Number(p.updatedAt) || Date.now(),
  }
  const m = (board.members || []).find((x) => x && x.id === userId)
  if (m && !m.statusMode && (found.statusMode === 'dnd' || found.statusMode === 'hidden')) {
    m.statusMode = found.statusMode
  }
  return true
}

`
  src = src.replace(anchor, helper + anchor)

  const joinAnchor = `      if (ws.user.id && name !== 'GUEST' && board.profiles && !board.profiles[ws.user.id]) {`
  mustFind(joinAnchor, 'join profile create block')
  src = src.replace(
    joinAnchor,
    `      // [profile-follow] Carry the profile over from another board link.
      if (await followProfile(id, board, ws.user.id, name, known.no)) changed = true
` + joinAnchor,
  )

  fs.writeFileSync(file, src)
  console.log('profile-follow: server/index.js updated')
} else {
  console.log('profile-follow: server/index.js already up to date')
}
