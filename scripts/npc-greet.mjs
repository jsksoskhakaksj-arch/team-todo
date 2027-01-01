// Patch server/ai.js at build time: add a 'greet' mode so the NPC can ask the
// AI for a short greeting line in the My Bro persona on every visit.
// The script is idempotent: if the file is already patched, it does nothing.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'ai.js')
let src = fs.readFileSync(file, 'utf8')

if (src.includes("mode === 'greet'")) {
  console.log('npc-greet: already patched')
} else {
  function replaceOnce(from, to, label) {
    if (!src.includes(from)) throw new Error('npc-greet: cannot find ' + label)
    src = src.replace(from, to)
  }

  replaceOnce(
    "const MODES = ['chat', 'duplicates', 'homework', 'organizer', 'announcement']",
    "const MODES = ['chat', 'duplicates', 'homework', 'organizer', 'announcement', 'greet']",
    'MODES',
  )

  replaceOnce(
    '  announcement: `ร่างประกาศสำหรับบอร์ดนี้จากหัวข้อหรือใจความที่ผู้ใช้ให้',
    [
      '  greet: `ผู้ใช้เพิ่งเปิดเว็บ และคุณกำลังโบกมือทักทาย',
      'ตอบเป็นคำทักทายสั้น ๆ ภาษาไทย 1 ประโยค ไม่เกิน 8 คำ ตามบุคลิกของคุณ (ขี้เล่น เป็นกันเอง)',
      'ห้ามใส่เครื่องหมายคำพูด ห้ามลงท้ายด้วยคำถาม ห้ามใช้หัวข้อ ลิสต์ หรืออีโมจิ และห้ามถามว่ามีอะไรให้ช่วย`,',
      '  announcement: `ร่างประกาศสำหรับบอร์ดนี้จากหัวข้อหรือใจความที่ผู้ใช้ให้',
    ].join('\n'),
    'MODE_TASK announcement',
  )

  replaceOnce(
    "    const boardId = cleanBoardId(body.boardId)\n    if (!boardId) return res.status(400).json({ error: 'bad_board', message: 'ไม่พบรหัสบอร์ด' })\n\n    const mode = MODES.includes(body.mode) ? body.mode : 'chat'",
    "    const boardId = cleanBoardId(body.boardId)\n    const mode = MODES.includes(body.mode) ? body.mode : 'chat'\n    const isGreet = mode === 'greet'\n    if (!isGreet && !boardId) return res.status(400).json({ error: 'bad_board', message: 'ไม่พบรหัสบอร์ด' })",
    'boardId check',
  )

  replaceOnce(
    "    let board\n    try {\n      board = await ensureBoard(boardId)\n    } catch (err) {\n      console.error('[team-ai] board load failed:', err.message)\n      return res.status(500).json({ error: 'board_failed', message: 'โหลดข้อมูลบอร์ดไม่สำเร็จ ลองใหม่อีกครั้ง' })\n    }\n\n    const context = buildBoardContext(board)\n    const system = `${PERSONA}\\n\\n=== ข้อมูลบอร์ดปัจจุบัน (ใช้เป็นข้อมูลจริงเท่านั้น) ===\\n${context}`",
    "    let board = null\n    if (!isGreet) {\n      try {\n        board = await ensureBoard(boardId)\n      } catch (err) {\n        console.error('[team-ai] board load failed:', err.message)\n        return res.status(500).json({ error: 'board_failed', message: 'โหลดข้อมูลบอร์ดไม่สำเร็จ ลองใหม่อีกครั้ง' })\n      }\n    }\n\n    // Greet uses the persona only (no board data) so the answer comes fast.\n    const context = board ? buildBoardContext(board) : ''\n    const system = isGreet ? PERSONA : `${PERSONA}\\n\\n=== ข้อมูลบอร์ดปัจจุบัน (ใช้เป็นข้อมูลจริงเท่านั้น) ===\\n${context}`",
    'board context',
  )

  replaceOnce(
    '    function buildRequest(modelName) {',
    '    const temperature = isGreet ? 0.95 : 0.75\n    const maxTokens = isGreet ? 512 : 1024\n\n    function buildRequest(modelName) {',
    'buildRequest',
  )

  replaceOnce(
    '            temperature: 0.75,\n            max_tokens: 1024,',
    '            temperature,\n            max_tokens: maxTokens,',
    'deepseek settings',
  )
  replaceOnce(
    'generationConfig: { temperature: 0.75, topP: 0.95, maxOutputTokens: 1024 }',
    'generationConfig: { temperature, topP: 0.95, maxOutputTokens: maxTokens }',
    'gemini settings',
  )

  fs.writeFileSync(file, src)
  console.log('npc-greet: patched server/ai.js')
}
