// Patch server/index.js at build time with the ADMIN / ADVISOR / MEMBER role rules:
// - Admin = link owner + chosen admins (board.admins). Main board starts with peem (#0005) and Pexm (#0001).
// - Admin can edit, delete, pin and archive any post; manage announcements, events and members.
// - Advisor (board.members[].role = 'advisor') can pin, manage announcements/events/members and
//   edit/delete own posts. Editing or deleting another member's post needs Admin approval.
// - Member keeps own posts only, no pin, no announcements/events, no approvals.
// - Only Admin approves requests; an Advisor never approves any request.
// Idempotent: does nothing when the role code is already in the file.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'index.js')
let src = fs.readFileSync(file, 'utf8')

if (src.includes('[roles]')) {
  console.log('roles: server/index.js already up to date')
} else {
  function replaceOnce(from, to, label) {
    if (!src.includes(from)) throw new Error('roles: cannot find ' + label)
    src = src.replace(from, to)
  }
  function replaceAll(from, to, label) {
    if (!src.includes(from)) throw new Error('roles: cannot find ' + label)
    src = src.split(from).join(to)
  }

  // 1. Board fields: admins + approvals, and the main board creator change.
  replaceOnce(
    'function normalize(b) {',
    [
      '// [roles] Admin list, approval requests, and the main board creator.',
      'function roleFields(b) {',
      '  const members = Array.isArray(b.members) ? b.members : []',
      '  const admins = Array.isArray(b.admins) ? b.admins.filter((x) => typeof x === \'string\') : []',
      '  const approvals = Array.isArray(b.approvals) ? b.approvals.filter((r) => r && r.id && r.postId).slice(-100) : []',
      '  let ownerId = typeof b.ownerId === \'string\' ? b.ownerId : \'\'',
      '  if ((b.id === DEFAULT_BOARD || b.id === LEGACY_BOARD) && members.length) {',
      '    const peem = members.find((m) => m && Number(m.no) === 5)',
      '    const pexm = members.find((m) => m && Number(m.no) === 1)',
      '    for (const m of [peem, pexm]) if (m && m.id && !admins.includes(m.id)) admins.push(m.id)',
      '    const cur = members.find((m) => m && m.id === ownerId)',
      '    // The link creator moves from Mai (#0007) to peem (#0005).',
      '    if (peem && peem.id && (!ownerId || (cur && Number(cur.no) === 7))) ownerId = peem.id',
      '  }',
      '  return { admins, approvals, ownerId }',
      '}',
      '',
      'function normalize(b) {',
    ].join('\n'),
    'normalize header',
  )
  replaceOnce(
    '    members: Array.isArray(b.members) ? b.members.filter((m) => m && m.id).slice(0, 300) : [],',
    '    members: Array.isArray(b.members) ? b.members.filter((m) => m && m.id).slice(0, 300) : [],\n    ...roleFields(b),',
    'normalize members',
  )

  // 2. Role helpers inside applyOp.
  replaceOnce(
    '  const isOwner = !!meId && board.ownerId === meId',
    [
      '  const isOwner = !!meId && board.ownerId === meId',
      '  // [roles] Admin = link owner + chosen admins. Advisor = member with role advisor.',
      '  const isAdmin = isOwner || (Array.isArray(board.admins) && board.admins.includes(meId))',
      '  const isAdvisor = (board.members || []).some((m) => m && m.id === meId && m.role === \'advisor\')',
      '  const isStaff = isAdmin || isAdvisor',
      '  const memberById = (id) => (board.members || []).find((m) => m && m.id === id)',
      '  const isAdminAccount = (id) => id === board.ownerId || (Array.isArray(board.admins) && board.admins.includes(id))',
    ].join('\n'),
    'isOwner line',
  )

  // 3. Announcements: staff only; staff can pin and manage.
  replaceOnce(
    "    case 'ann.add': {\n      const title = str(d.title, 140)",
    "    case 'ann.add': {\n      if (!isStaff) return false\n      const title = str(d.title, 140)",
    'ann.add',
  )
  replaceAll('if (!isOwner) return false', 'if (!isStaff) return false', 'pin checks')
  replaceOnce(
    '        if (!owns(a)) return false',
    '        if (!(owns(a) || isStaff)) return false',
    'ann.update edit check',
  )
  replaceOnce(
    "    case 'ann.delete': {\n      const a = find('announcements', d.id)\n      if (!a || !owns(a)) return false",
    "    case 'ann.delete': {\n      const a = find('announcements', d.id)\n      if (!a || !(owns(a) || isStaff)) return false",
    'ann.delete',
  )
  replaceOnce(
    '      if (i === -1 || !owns(board.announcements[i])) return false',
    '      if (i === -1 || !(owns(board.announcements[i]) || isStaff)) return false',
    'ann.archive',
  )

  // 4. Posts: Admin edits/deletes any post; Advisor needs approval for others' posts.
  replaceOnce(
    '        if (!owns(p)) return false',
    '        if (!(owns(p) || isAdmin)) return false',
    'post.update edit check',
  )
  replaceOnce(
    "    case 'post.delete': {\n      const p = find('posts', d.id)\n      if (!p || !owns(p)) return false\n      board.posts = board.posts.filter((x) => x.id !== d.id)\n      return true\n    }",
    [
      "    case 'post.delete': {",
      "      const p = find('posts', d.id)",
      '      if (!p || !(owns(p) || isAdmin)) return false',
      '      board.posts = board.posts.filter((x) => x.id !== d.id)',
      '      if (Array.isArray(board.approvals)) board.approvals = board.approvals.filter((r) => r && r.postId !== d.id)',
      '      return true',
      '    }',
    ].join('\n'),
    'post.delete',
  )
  replaceOnce(
    '      if (i === -1 || !owns(board.posts[i])) return false',
    '      if (i === -1 || !(owns(board.posts[i]) || isAdmin)) return false',
    'post.archive',
  )

  // 5. Events: staff only.
  replaceOnce(
    "    case 'event.add': {\n      const title = str(d.title, 120)",
    "    case 'event.add': {\n      if (!isStaff) return false\n      const title = str(d.title, 120)",
    'event.add',
  )
  replaceOnce(
    "    case 'event.delete': {\n      const e = find('events', d.id)\n      if (!e || !owns(e)) return false",
    "    case 'event.delete': {\n      const e = find('events', d.id)\n      if (!e || !(owns(e) || isStaff)) return false",
    'event.delete',
  )

  // 6. Archive delete is Admin only.
  replaceOnce(
    "    case 'archive.delete': {\n      board.archive = board.archive.filter((x) => x.id !== d.id)",
    "    case 'archive.delete': {\n      if (!isAdmin) return false\n      board.archive = board.archive.filter((x) => x.id !== d.id)",
    'archive.delete',
  )

  // 7. New ops: member management + post edit/delete approvals.
  replaceOnce(
    '    default:\n      return false\n  }\n}',
    [
      '    // [roles] Staff manage members: pick Advisors, remove members. Admin accounts are protected.',
      "    case 'member.role': {",
      '      if (!isStaff || !meId) return false',
      '      const target = memberById(str(d.id, 40))',
      '      if (!target || isAdminAccount(target.id)) return false',
      "      if (d.role === 'advisor') target.role = 'advisor'",
      '      else delete target.role',
      '      return true',
      '    }',
      "    case 'member.remove': {",
      '      if (!isStaff || !meId) return false',
      '      const targetId = str(d.id, 40)',
      '      const target = memberById(targetId)',
      '      if (!target || targetId === meId || isAdminAccount(targetId)) return false',
      '      board.members = (board.members || []).filter((m) => m && m.id !== targetId)',
      '      return true',
      '    }',
      '    // [roles] Advisor asks Admin before editing or deleting another member\'s post.',
      "    case 'approval.request': {",
      '      if (!meId || isAdmin || !isAdvisor) return false',
      "      const p = find('posts', d.id)",
      '      if (!p || owns(p)) return false',
      "      const action = d.action === 'delete' ? 'delete' : d.action === 'edit' ? 'edit' : ''",
      '      if (!action) return false',
      '      const text = str(d.text, 1200)',
      "      if (action === 'edit' && !text) return false",
      '      board.approvals = Array.isArray(board.approvals) ? board.approvals : []',
      '      if (board.approvals.some((r) => r && r.postId === p.id && r.action === action && r.byId === meId)) return false',
      '      board.approvals.push({ id: uid(), postId: p.id, action, text, byId: meId, byName: me, createdAt: Date.now() })',
      '      if (board.approvals.length > 100) board.approvals = board.approvals.slice(-100)',
      '      return true',
      '    }',
      "    case 'approval.cancel': {",
      '      const list = Array.isArray(board.approvals) ? board.approvals : []',
      '      const next = list.filter((r) => !(r && r.id === d.id && r.byId === meId))',
      '      if (next.length === list.length) return false',
      '      board.approvals = next',
      '      return true',
      '    }',
      '    // [roles] Only Admin approves. An Advisor never approves any request.',
      "    case 'approval.decide': {",
      '      if (!isAdmin || !meId) return false',
      '      const list = Array.isArray(board.approvals) ? board.approvals : []',
      '      const reqItem = list.find((r) => r && r.id === d.id)',
      '      if (!reqItem) return false',
      '      if (reqItem.byId === meId) return false',
      '      board.approvals = list.filter((r) => r && r.id !== reqItem.id)',
      '      if (!d.ok) return true',
      "      const p = find('posts', reqItem.postId)",
      '      if (!p) return true',
      "      if (reqItem.action === 'delete') {",
      '        board.posts = board.posts.filter((x) => x.id !== p.id)',
      "      } else if (reqItem.action === 'edit' && reqItem.text) {",
      '        p.text = str(reqItem.text, 1200)',
      '        p.editedAt = Date.now()',
      '      }',
      '      return true',
      '    }',
      '    default:',
      '      return false',
      '  }',
      '}',
    ].join('\n'),
    'default switch branch',
  )

  fs.writeFileSync(file, src)
  console.log('roles: patched server/index.js')
}
