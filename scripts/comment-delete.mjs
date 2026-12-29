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

if (!src.includes("case 'post.comment.delete'")) {
  const annAdd = "    case 'post.add': {"
  mustFind(annAdd, 'post.add block')
  const annOp = `    case 'ann.comment.delete': {
      const a = find('announcements', d.id)
      if (!a) return false
      const c = (a.comments || []).find((x) => x.id === d.commentId)
      if (!c || !owns(c)) return false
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
      if (!c || !owns(c)) return false
      p.comments = p.comments.filter((x) => x.id !== c.id && x.parent !== c.id)
      return true
    }
`
  src = src.replace(postDel, postOp + postDel)
  fs.writeFileSync(file, src)
  console.log('comment-delete: server/index.js updated')
} else {
  console.log('comment-delete: server/index.js already up to date')
}
