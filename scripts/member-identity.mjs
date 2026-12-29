// Patch server/index.js so a new member's name and identity reach every device:
// 1. Each named member gets a profile record, keyed by user id.
// 2. When one tab or device sets or changes the name, every open socket of
//    that user id uses the same current name (presence, chat and ops).
// Idempotent: does nothing when the ops are already in the file.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'index.js')
let src = fs.readFileSync(file, 'utf8')

function mustFind(needle, label) {
  if (!src.includes(needle)) throw new Error('member-identity: cannot find ' + label)
}

if (!src.includes('[member-identity]')) {
  const legacyBlock = `      if (ws.user.id && legacy && !legacy.userId && legacyKey !== ws.user.id) {
        if (!board.profiles[ws.user.id]) {
          board.profiles[ws.user.id] = { ...legacy, name, userId: ws.user.id }
        }
        delete board.profiles[legacyKey]
        changed = true
      }`
  mustFind(legacyBlock, 'legacy profile copy block')
  const profileBlock = legacyBlock + `
      // [member-identity] Every named member has a profile, so other devices
      // can find their name and number by user id right after they join.
      if (ws.user.id && name !== 'GUEST' && board.profiles && !board.profiles[ws.user.id]) {
        board.profiles[ws.user.id] = {
          name,
          userId: ws.user.id,
          bio: '',
          avatar: '',
          color: known.color || ws.user.color,
          no: known.no,
          privacy: { showPosts: true },
          updatedAt: Date.now(),
        }
        changed = true
      }`
  src = src.replace(legacyBlock, profileBlock)

  const noLine = `      ws.user.no = known.no`
  mustFind(noLine, 'join user.no line')
  const syncBlock = noLine + `
      // [member-identity] Keep every open tab or device of this user id on
      // the same current name, so presence and posts never show an old name.
      for (const u of roomOf(id).values()) {
        if (u && u.id === ws.user.id) {
          u.name = name
          u.color = ws.user.color
          u.no = known.no
        }
      }`
  src = src.replace(noLine, syncBlock)

  fs.writeFileSync(file, src)
  console.log('member-identity: server/index.js updated')
} else {
  console.log('member-identity: server/index.js already up to date')
}
