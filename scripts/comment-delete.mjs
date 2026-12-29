// Patch server/index.js so a user can delete their own comment on a post or
// an announcement. Deleting a top comment also removes its replies.
// Idempotent: does nothing when the ops are already in the file.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'index.js')
let src = fs.readFileSync(file, 'utf8')

function mustFind(needle, label) {
  if (!src.includes(needle)) throw new Error('comment-delete: cannot find ' + label)
}

const oldCheck = "      if (!c || !owns(c)) return false"
// The author name is also accepted so old comments (posted with another
// device id before Google sign-in) can still be deleted by their author.
const newCheck = "      if (!c || !(owns(c) || c.author === me)) return false"

if (!src.includes("case 'post.comment.delete'")) {
  const annAdd = "    case 'post.add': {"
  mustFind(annAdd, 'post.add block')
  const annOp = `    case 'ann.comment.delete': {
      const a = find('announcements', d.id)
      if (!a) return false
      const c = (a.comments || []).find((x) => x.id === d.commentId)
${newCheck}
      a.comments = a.comments.filter((x) => x.id !== c.id && x.parent !== c.id)
      return true
    }

`
  src = src.replace(annAdd, annOp + annAdd)
  const postDel = "    case 'post.delete': {"
  mustFind(postDel, 'post.delete block')
  const postOp = `    case 'post.comment.delete': {
      const p = find('posts', d.id)
      if (!p) return false
      const c = (p.comments || []).find((x) => x.id === d.commentId)
${newCheck}
      p.comments = p.comments.filter((x) => x.id !== c.id && x.parent !== c.id)
      return true
    }
`
  src = src.replace(postDel, postOp + postDel)
  fs.writeFileSync(file, src)
  console.log('comment-delete: server/index.js updated')
} else if (src.includes(oldCheck)) {
  src = src.split(oldCheck).join(newCheck)
  fs.writeFileSync(file, src)
  console.log('comment-delete: server/index.js updated (name check)')
} else {
  console.log('comment-delete: server/index.js already up to date')
}
