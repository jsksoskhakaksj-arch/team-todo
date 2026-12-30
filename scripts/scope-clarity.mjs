// Patch server/ai.js at build time: Scope & Clarity Reviewer checks one block
// of text (auto-detects the content type) and can rewrite it on request.
// The script is idempotent: if the file is already patched, it does nothing.
import fs from 'node:fs'
import path from 'node:path'

const file = path.join(process.cwd(), 'server', 'ai.js')
let src = fs.readFileSync(file, 'utf8')
let touched = false

const NEW_PROMPT = [
  "  duplicates: `ตรวจสอบเนื้อหาที่ผู้ใช้ให้ (อาจเป็นงาน ประกาศ โพสต์ หรือข้อความอื่น) ก่อนนำไปโพสต์ ระบุประเภทเนื้อหาเองจากข้อความ ไม่ต้องให้ผู้ใช้เลือกประเภท",
  "ตรวจ 3 ด้านตามความเหมาะกับประเภทเนื้อหา (ไม่บังคับให้ทุกประเภทมีข้อมูลเหมือนกัน):",
  "1. Missing Information — ข้อมูลสำคัญที่ขาดไปสำหรับเนื้อหาประเภทนั้น เช่น วันส่ง กำหนด ผู้รับผิดชอบ เงื่อนไข",
  "2. Ambiguity Detection — คำหรือข้อความที่คลุมเครือ เข้าใจได้หลายแบบ",
  "3. Scope Validation — ขอบเขตงานหรือประกาศชัดเจนแค่ไหน ครอบคลุมหรือกว้างเกินไปหรือไม่",
  "รูปแบบผลลัพธ์:",
  "- เริ่มด้วย \"ประเภทเนื้อหา: ...\" และ \"สถานะความสมบูรณ์: ครบถ้วน / ยังขาดบางส่วน / ยังขาดข้อมูลสำคัญ\"",
  "- หัวข้อ \"ข้อมูลที่ขาดหาย\" ลิสต์เป็นข้อ ๆ (ถ้าไม่มีให้บอกว่าไม่มี)",
  "- หัวข้อ \"จุดที่กำกวม\" ลิสต์เป็นข้อ ๆ (ถ้าไม่มีให้บอกว่าไม่มี)",
  "- หัวข้อ \"ข้อเสนอแนะ\" บอกวิธีแก้แบบทำได้จริง",
  "- ถ้าเนื้อหาสั้นหรือว่างเกินไป ให้บอกว่าต้องการข้อมูลอะไรเพิ่ม`,",
  "  duplicatesRewrite: `ปรับปรุงเนื้อหาต้นฉบับที่ผู้ใช้ให้ (งาน ประกาศ หรือข้อความอื่น) ให้ชัดเจนและครบถ้วนขึ้น",
  "รูปแบบผลลัพธ์:",
  "- บรรทัดแรก: \"เนื้อหาฉบับปรับปรุง:\"",
  "- ตามด้วยเนื้อหาที่ปรับปรุงแล้ว โดยคงเจตนาเดิมของผู้ใช้ เติมเฉพาะข้อมูลที่จำเป็นซึ่งสรุปได้จากต้นฉบับหรือจากบริบทบอร์ด และทำเครื่องหมาย [ต้องยืนยัน: ...] ในจุดที่ยังไม่รู้ข้อมูลจริง ห้ามแต่งวันส่งหรือชื่อคนขึ้นเอง",
  "- หลังเนื้อหา เพิ่มหัวข้อ \"สิ่งที่เปลี่ยน\" ลิสต์สั้น ๆ ว่าปรับอะไรบ้าง",
  "- อย่าบอกว่าได้โพสต์หรือบันทึกเนื้อหาลงบอร์ดแล้ว`,",
].join('\n')

const NEW_HANDLER = [
  "    if (mode !== 'chat') {",
  "      const isReview = mode === 'duplicates'",
  "      const action = isReview && body.action === 'rewrite' ? 'rewrite' : 'review'",
  "      task = isReview && action === 'rewrite' ? MODE_TASK.duplicatesRewrite : MODE_TASK[mode]",
  "      if (prompt) task += `\\n\\nคำขอเพิ่มเติมจากผู้ใช้: ${prompt}`",
  "      if (isReview) {",
  "        const content = clip(body.text, 2000)",
  "        if (content) {",
  "          task +=",
  "            action === 'rewrite'",
  "              ? `\\n\\nเนื้อหาต้นฉบับที่ผู้ใช้ให้ปรับปรุง:\\n${content}`",
  "              : `\\n\\nเนื้อหาที่ผู้ใช้ต้องการตรวจสอบ:\\n${content}`",
  "        }",
  "      }",
  "    }",
].join('\n')

if (!src.includes('duplicatesRewrite:')) {
  const start = src.indexOf('  duplicates: `')
  const end = src.indexOf('  homework: `', start)
  if (start === -1 || end === -1) throw new Error('scope-clarity: cannot find duplicates prompt')
  src = src.slice(0, start) + NEW_PROMPT + '\n' + src.slice(end)
  touched = true
}

if (!src.includes('body.action === \'rewrite\'')) {
  const start = src.indexOf("    if (mode !== 'chat') {")
  const end = src.indexOf('\n\n    // DeepSeek uses', start)
  if (start === -1 || end === -1) throw new Error('scope-clarity: cannot find task block')
  src = src.slice(0, start) + NEW_HANDLER + src.slice(end)
  touched = true
}

if (touched) {
  fs.writeFileSync(file, src)
  console.log('scope-clarity: patched server/ai.js')
} else {
  console.log('scope-clarity: already patched')
}
