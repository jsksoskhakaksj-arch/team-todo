// Patch server/ai.js at build time: turn the Duplicate Detector mode into the
// Scope & Clarity Reviewer (check job/announcement drafts for missing details).
// The script is idempotent: if the file is already patched, it does nothing.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'ai.js')
let src = fs.readFileSync(file, 'utf8')
let touched = false

const NEW_PROMPT = [
  "  duplicates: `ตรวจสอบความชัดเจนของชื่องานหรือประกาศที่จะโพสต์ก่อนโพสต์ ว่าข้อมูลสำคัญครบหรือไม่ เช่น วันส่ง/กำหนดส่ง ผู้รับผิดชอบหรือคนที่ต้องทำ เงื่อนไขหรือรายละเอียดที่คลุมเครือ",
  "รูปแบบผลลัพธ์:",
  "- ขึ้นต้นด้วยข้อสรุปสั้น ๆ ว่าพร้อมโพสต์หรือยังขาดข้อมูลสำคัญ",
  "- ลิสต์ข้อมูลที่ขาดหรือไม่ชัดเป็นข้อ ๆ พร้อมบอกว่าทำไมสำคัญ และควรเติมหรือถามอะไร",
  "- ถ้าพบข้อความคลุมเครือ ให้เสนอชื่อหรือคำอธิบายที่ชัดขึ้น 1 แบบ",
  "- ถ้าข้อมูลครบแล้ว ให้บอกว่าพร้อมโพสต์ และชี้จุดที่ยังกำกวมได้ถ้ามี",
  "- ถ้าไม่มีชื่อหรือรายละเอียดให้ตรวจ ให้บอกว่าต้องการชื่อหรือรายละเอียดก่อน`,",
].join('\n')

const NEW_DRAFT = [
  "      if (mode === 'duplicates' && body.draft && typeof body.draft === 'object') {",
  "        const d = {",
  "          title: clip(body.draft.title, 120),",
  "          due: clip(body.draft.due, 60),",
  "          assignee: clip(body.draft.assignee, 80),",
  "          desc: clip(body.draft.desc, 400),",
  "        }",
  "        if (d.title || d.desc || d.due || d.assignee) {",
  "          task += `\\n\\nข้อความที่ผู้ใช้กำลังจะโพสต์ (ให้ตรวจว่าข้อมูลสำคัญครบและเงื่อนไขชัดเจนไหม):\\nชื่อ: ${d.title || 'ไม่ระบุ'}\\nวันส่ง/กำหนด: ${d.due || 'ไม่ระบุ'}\\nผู้รับผิดชอบ: ${d.assignee || 'ไม่ระบุ'}\\nรายละเอียด: ${d.desc || 'ไม่ระบุ'}`",
  "        }",
  "      }",
].join('\n')

if (!src.includes('ตรวจสอบความชัดเจนของชื่องานหรือประกาศ')) {
  const start = src.indexOf('  duplicates: `')
  const end = src.indexOf('  homework: `', start)
  if (start === -1 || end === -1) throw new Error('scope-clarity: cannot find duplicates prompt')
  src = src.slice(0, start) + NEW_PROMPT + '\n' + src.slice(end)
  touched = true
}

if (!src.includes('due: clip(body.draft.due, 60)')) {
  const start = src.indexOf("      if (mode === 'duplicates' && body.draft")
  const end = src.indexOf('\n    }\n\n    // DeepSeek uses', start)
  if (start === -1 || end === -1) throw new Error('scope-clarity: cannot find draft block')
  src = src.slice(0, start) + NEW_DRAFT + src.slice(end)
  touched = true
}

if (touched) {
  fs.writeFileSync(file, src)
  console.log('scope-clarity: patched server/ai.js')
} else {
  console.log('scope-clarity: already patched')
}
