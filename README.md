# Team Todo — เว็บบอร์ดทีม/ห้องเรียน

เว็บแอปสำหรับจัดการงานและสื่อสารในทีมหรือห้องเรียน: การบ้าน ประกาศ โพสต์ชุมชน ปฏิทิน ไฟล์ และ Team AI

## เริ่มใช้งาน

```bash
npm install
npm run dev
```

เปิด http://localhost:5173 (frontend) และ http://localhost:3003 (API)

## โครงสร้าง

- `src/` — React + TypeScript + Vite (frontend)
- `server/` — Express + Postgres/JSON (backend)
- `scripts/` — build helpers (server patches, icons)
- `public/` — static assets and PWA icons

## ฟีเจอร์

- หน้าแรก สรุปงานและประกาศ
- การบ้าน (เพิ่ม/แก้/ทำเสร็จ)
- ประกาศ (ปักหมุด/สำคัญ)
- โพสต์ชุมชน + คอมเมนต์
- ปฏิทินกิจกรรม
- ไฟล์แนบ
- สมาชิกและโปรไฟล์
- Team AI (My Bro) — 5 เครื่องมือ

## บอร์ด

- `/?b=team` บอร์ดหลัก
- `/?b=marketing` อีกบอร์ดแยกข้อมูลกัน

## Team AI (DeepSeek API หรือ Gemini API)

หน้า **Team AI** ในเว็บมี 5 เครื่องมือ ทำงานจากข้อมูลจริงในบอร์ดผ่านเซิร์ฟเวอร์ Node (คีย์ไม่เคยถูกส่งไปที่เบราว์เซอร์)

1. **Duplicate Detector** — ตรวจหางาน ประกาศ หรือโพสต์ที่ซ้ำ/คล้ายกัน (ใส่ชื่องานที่จะโพสต์เพื่อเทียบกับของเดิมได้)
2. **Homework Summary** — สรุปการบ้านที่ต้องส่ง งานค้าง เลยกำหนด และใกล้ถึงกำหนด
3. **AI Chat** — คุยกับ Team AI เรื่องข้อมูลในบอร์ด (บุคลิก Smart · Chill · Funny · Reliable)
4. **Task Organizer** — วิเคราะห์งานและแนะนำลำดับความสำคัญ/การแบ่งงาน
5. **Announcement Writer** — ร่างประกาศให้ตรวจแก้ก่อนเผยแพร่

Team AI ใช้ DeepSeek ก่อนเมื่อมี `DEEPSEEK_API_KEY` ถ้าไม่มีจะใช้ Gemini เมื่อมี `GEMINI_API_KEY`

**ใช้ DeepSeek (โมเดลเริ่มต้น `deepseek-flash`):**

1. สร้างคีย์ที่ https://platform.deepseek.com/api_keys แล้วเติมเครดิต (DeepSeek คิดเงินตามการใช้งาน)
2. Render → บริการ **team-todo** → **Environment** → เพิ่ม `DEEPSEEK_API_KEY` = คีย์ที่ได้
3. (ไม่บังคับ) เพิ่ม `DEEPSEEK_MODEL` ถ้าอยากเปลี่ยนรุ่น เช่น `deepseek-v4-pro`
4. Save แล้วรอ deploy เปิด `/api/ai/status` ดู `"ready":true` และ `"provider":"deepseek"` แล้วเข้าเมนู **Team AI**

**ใช้ Gemini (ฟรี):**

1. สร้างคีย์ฟรีที่ https://aistudio.google.com/apikey (Google AI Studio)
2. Render → บริการ **team-todo** → **Environment** → เพิ่ม `GEMINI_API_KEY` = คีย์ที่ได้
3. (ไม่บังคับ) เพิ่ม `GEMINI_MODEL` ถ้าอยากเปลี่ยนรุ่น โมเดลเริ่มต้นคือ `gemini-3.5-flash-lite`
4. Save แล้วรอ deploy เปิด `/api/ai/status` ดู `"ready":true` แล้วเข้าเมนู **Team AI**

Team AI อ่านเฉพาะข้อมูลบอร์ด (การบ้าน ประกาศ โพสต์ สมาชิก อีเวนต์ บันทึกทีม) ไม่ได้แก้ไขข้อมูลในบอร์ดเอง และไม่ส่งข้อความแชทส่วนตัวไปให้โมเดล

## ขึ้นออนไลน์

**GitHub Pages ใช้ไม่ได้กับโปรเจกต์นี้** เพราะ Pages เสิร์ฟได้แค่ไฟล์ static แต่แอปนี้ต้องรัน Node server และมีฐานข้อมูล

วิธีที่แนะนำ: deploy ทั้ง frontend + backend บน Render (หรือ Vercel + Render) โดยตั้ง environment variables:

- `DATABASE_URL` — Postgres (เช่น Supabase pooler port 5432)
- `DEEPSEEK_API_KEY` — คีย์ DeepSeek (ถ้าต้องการTeam AI)
- `GEMINI_API_KEY` — คีย์ Gemini (ทางเลือก)

## เวอร์ชัน

UP 6.1.7
