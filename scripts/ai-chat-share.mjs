// Patch server/index.js at build time: shared AI chat for linked accounts.
// When a primary id and an alternate id are linked (idLinks), both accounts
// can read and save one AI chat history, unless sharing is switched off.
// The script is idempotent: if the file is already patched, it does nothing.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'index.js')
let src = fs.readFileSync(file, 'utf8')

if (src.includes('[ai-chat-share]')) {
  console.log('ai-chat-share: already patched')
} else {
  const anchor = "app.get('/api/health',"
  if (!src.includes(anchor)) throw new Error('ai-chat-share: cannot find /api/health route')

  const block = [
    '// [ai-chat-share] Shared AI Chat history for a linked primary/alternate id pair.',
    "const AI_CHAT_FILE = path.join(DATA_DIR, 'ai-chats.json')",
    'let aiChats = {}',
    'try {',
    "  if (fs.existsSync(AI_CHAT_FILE)) aiChats = JSON.parse(fs.readFileSync(AI_CHAT_FILE, 'utf8')) || {}",
    '} catch {',
    '  aiChats = {}',
    '}',
    'let aiChatsPoolReady = false',
    'async function aiChatsDb() {',
    '  if (!pool) return false',
    '  if (!aiChatsPoolReady) {',
    "    await pool.query('create table if not exists ai_chats (key text primary key, data jsonb not null)')",
    '    aiChatsPoolReady = true',
    '  }',
    '  return true',
    '}',
    'async function aiChatsLoad(key) {',
    '  try {',
    '    if (await aiChatsDb()) {',
    "      const r = await pool.query('select data from ai_chats where key = $1', [key])",
    '      return r.rows[0] ? r.rows[0].data : null',
    '    }',
    '  } catch (err) {',
    "    console.error('ai chat read failed:', err.message)",
    '    return null',
    '  }',
    '  return aiChats[key] || null',
    '}',
    'async function aiChatsSave(key, data) {',
    '  try {',
    '    if (await aiChatsDb()) {',
    "      await pool.query('insert into ai_chats (key, data) values ($1, $2::jsonb) on conflict (key) do update set data = excluded.data', [key, JSON.stringify(data)])",
    '      return',
    '    }',
    '  } catch (err) {',
    "    console.error('ai chat save failed:', err.message)",
    '    return',
    '  }',
    '  aiChats[key] = data',
    '  try {',
    '    fs.writeFileSync(AI_CHAT_FILE, JSON.stringify(aiChats, null, 2))',
    '  } catch {}',
    '}',
    'const cleanAiChat = (list) =>',
    '  Array.isArray(list)',
    '    ? list',
    "        .filter((m) => m && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string' && m.text.trim())",
    '        .slice(-50)',
    "        .map((m) => ({ role: m.role, text: m.text.trim().slice(0, 1500) }))",
    '    : []',
    'async function aiChatLink(boardId, userId, altId) {',
    '  if (!boardId || !userId || !altId || userId === altId) return null',
    '  const board = await ensureBoard(boardId)',
    '  const linked = (board.idLinks || []).some(',
    '    (l) => l && ((l.a === userId && l.b === altId) || (l.a === altId && l.b === userId)),',
    '  )',
    '  if (!linked) return null',
    "  return { key: boardId + ':' + [userId, altId].sort().join('+') }",
    '}',
    "app.get('/api/ai-chat', async (req, res) => {",
    '  try {',
    "    const boardId = String(req.query.b || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)",
    "    const userId = str(req.query.userId, 40)",
    "    const altId = str(req.query.altId, 40)",
    '    const link = await aiChatLink(boardId, userId, altId)',
    "    res.setHeader('Cache-Control', 'no-store')",
    '    if (!link) return res.json({ linked: false, shared: false, messages: [] })',
    '    const data = await aiChatsLoad(link.key)',
    "    res.json({ linked: true, shared: data ? data.shared !== false : true, messages: cleanAiChat(data && data.messages) })",
    '  } catch (err) {',
    "    console.error('ai chat get failed:', err.message)",
    "    res.status(500).json({ error: 'ai_chat_failed', message: 'โหลดประวัติ AI Chat ไม่สำเร็จ' })",
    '  }',
    '})',
    "app.post('/api/ai-chat', express.json({ limit: '64kb' }), async (req, res) => {",
    '  try {',
    "    const body = req.body && typeof req.body === 'object' ? req.body : {}",
    "    const boardId = String(body.boardId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)",
    '    const userId = str(body.userId, 40)',
    '    const altId = str(body.altId, 40)',
    '    const link = await aiChatLink(boardId, userId, altId)',
    "    if (!link) return res.status(404).json({ error: 'not_linked', message: 'ยังไม่ได้ผูกไอดีนี้กับบัญชีหลัก' })",
    "    const data = { shared: body.shared !== false, messages: cleanAiChat(body.messages), updatedAt: Date.now() }",
    '    await aiChatsSave(link.key, data)',
    '    res.json({ ok: true, linked: true, shared: data.shared })',
    '  } catch (err) {',
    "    console.error('ai chat save failed:', err.message)",
    "    res.status(500).json({ error: 'ai_chat_failed', message: 'บันทึกประวัติ AI Chat ไม่สำเร็จ' })",
    '  }',
    '})',
    '',
  ].join('\n')

  src = src.replace(anchor, block + anchor)
  fs.writeFileSync(file, src)
  console.log('ai-chat-share: patched server/index.js')
}
