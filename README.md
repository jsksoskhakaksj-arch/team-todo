# TO-DO LIST — Team Board

เว็บ to-do list ดีไซน์สไตล์โปสเตอร์ขาวดำ ใช้กันเป็นทีมได้ ทุกคนที่เปิดลิงก์เดียวกันเห็นบอร์ดเดียวกัน และอัปเดตกันแบบเรียลไทม์

## ฟีเจอร์

- เพิ่ม / แก้ / ลบงาน ในตารางเดียว (วันที่, ความสำคัญ, ชื่องาน, คนรับผิดชอบ)
- ติ๊กช่อง IN PROGRESS และ DONE, ปุ่ม CLEAR DONE
- เรียงงานตามวันที่ให้เอง
- โน้ตของทีม แก้ร่วมกันได้
- ซิงก์เรียลไทม์ผ่าน WebSocket: เพิ่มงานแล้วคนอื่นเห็นทันที
- เห็นรายชื่อคนที่ออนไลน์อยู่
- ตั้งชื่อตัวเองครั้งแรก และเปลี่ยนชื่อได้ตลอด
- แชร์ลิงก์ให้ทีมด้วยปุ่ม SHARE LINK
- เก็บข้อมูลลง PostgreSQL (ถ้าตั้ง `DATABASE_URL`) หรือไฟล์ JSON ในเครื่อง
- รองรับมือถือ (1 งาน = 1 การ์ด)

## โครงสร้าง

```
index.html            หน้าเว็บ (Vite entry)
src/main.tsx          จุดเริ่ม React
src/App.tsx           หน้าจอหลักและคอมโพเนนต์ทั้งหมด
src/useBoard.ts       ตัวเชื่อม WebSocket + state ของบอร์ด
src/types.ts          ชนิดข้อมูลและฟังก์ชันช่วย
src/styles.css        ดีไซน์ทั้งหมด
server/index.js       เซิร์ฟเวอร์ Express + WebSocket + ที่เก็บข้อมูล
render.yaml           ตั้งค่าสำหรับ deploy บน Render (web + postgres)
```

## รันในเครื่อง

ต้องใช้ Node.js 20 ขึ้นไป

```bash
npm install
npm run build
npm start
```

เปิด http://localhost:3003

ถ้าไม่ตั้ง `DATABASE_URL` ข้อมูลจะเก็บที่ `data/boards.json`

โหมดพัฒนา (แก้โค้ดแล้วรีเฟรชเอง):

```bash
npm run dev
```

เปิด http://localhost:5173 (Vite proxy ส่ง `/ws` ไปที่พอร์ต 3003)

## ฐานข้อมูล (Supabase Postgres)

ตั้งค่า environment variable `DATABASE_URL` เป็น connection string ของ Supabase Postgres แบบ **Session pooler** (ใช้ IPv4 ได้ ผ่าน Render)

1. เข้า Supabase Dashboard → โปรเจกต์ของคุณ → **Connect**
2. เลือก **Session pooler** (พอร์ต 5432) จะได้สตริงหน้าตาแบบนี้
   ```
   postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?sslmode=require
   ```
3. แทน `[PASSWORD]` ด้วยรหัสฐานข้อมูล (ถ้ามีอักขระพิเศษให้ encode เช่น `@` → `%40`)
4. เอาไปใส่ใน Render → บริการ **team-todo** → **Environment** → แก้ค่า `DATABASE_URL` แล้ว Save (Render จะ deploy ใหม่)

เซิร์ฟเวอร์จะสร้างตาราง `boards`, `blobs`, `user_accounts`, `push_subs`, `push_config` ให้เองตอนเริ่ม เปิด `/api/health` แล้วดู `"storage":"postgres"` เพื่อยืนยันว่าเชื่อมต่อแล้ว

**ถ้ามีข้อมูลเดิมอยู่ใน Render Postgres** ให้คัดลอกไป Supabase ก่อนเปลี่ยน `DATABASE_URL`:

```bash
SOURCE_DATABASE_URL="postgresql://...ของ Render เดิม..." \
TARGET_DATABASE_URL="postgresql://...ของ Supabase..." \
node scripts/migrate-to-supabase.mjs
```

สคริปต์จะคัดลอกบอร์ด รูป/ไฟล์ บัญชี Google และข้อมูลแจ้งเตือนให้ครบ (ถ้าไม่คัดลอก ข้อมูลเก่าจะไม่โผล่ใน Supabase)

## หลายบอร์ด

บอร์ดอ้างอิงจากค่า `b` ในลิงก์ ค่าเริ่มต้นคือ `team`

- `/?b=team` บอร์ดหลัก
- `/?b=marketing` อีกบอร์ดแยกข้อมูลกัน

## Team AI (Gemini API หรือ DeepSeek API)

หน้า **Team AI** ในเว็บมี 5 เครื่องมือ ทำงานจากข้อมูลจริงในบอร์ดผ่านเซิร์ฟเวอร์ Node (คีย์ไม่เคยถูกส่งไปที่เบราว์เซอร์)

1. **Scope & Clarity Reviewer** — ตรวจชื่องาน/ประกาศก่อนโพสต์ว่าขาดข้อมูลสำคัญไหม เช่น ไม่มีวันส่ง ไม่ระบุคนรับ เงื่อนไขคลุมเครือ
2. **Homework Summary** — สรุปการบ้านที่ต้องส่ง งานค้าง เลยกำหนด และใกล้ถึงกำหนด
3. **AI Chat** — คุยกับ Team AI เรื่องข้อมูลในบอร์ด (บุคลิก Smart · Chill · Funny · Reliable)
4. **Task Organizer** — วิเคราะห์งานและแนะนำลำดับความสำคัญ/การแบ่งงาน
5. **Announcement Writer** — ร่างประกาศให้ตรวจแก้ก่อนเผยแพร่

Team AI ใช้ Gemini ก่อน (ฟรี) เมื่อมี `GEMINI_API_KEY` ถ้าไม่มีจะใช้ DeepSeek เมื่อมี `DEEPSEEK_API_KEY`

**ใช้ Gemini (ฟรี, ค่าเริ่มต้น):**

1. สร้างคีย์ฟรีที่ https://aistudio.google.com/apikey (Google AI Studio)
2. Render → บริการ **team-todo** → **Environment** → เพิ่ม `GEMINI_API_KEY` = คีย์ที่ได้
3. (ไม่บังคับ) เพิ่ม `GEMINI_MODEL` ถ้าอยากเปลี่ยนรุ่น โมเดลเริ่มต้นคือ `gemini-3.5-flash-lite`
4. Save แล้วรอ deploy เปิด `/api/ai/status` ดู `"ready":true` และ `"provider":"gemini"` แล้วเข้าเมนู **Team AI**

**ใช้ DeepSeek (มีค่าใช้จ่าย, โมเดลเริ่มต้น `deepseek-flash`):**

1. สร้างคีย์ที่ https://platform.deepseek.com/api_keys แล้วเติมเครดิต (DeepSeek คิดเงินตามการใช้งาน)
2. Render → บริการ **team-todo** → **Environment** → เพิ่ม `DEEPSEEK_API_KEY` = คีย์ที่ได้ และเพิ่ม `AI_PROVIDER` = `deepseek`
3. (ไม่บังคับ) เพิ่ม `DEEPSEEK_MODEL` ถ้าอยากเปลี่ยนรุ่น เช่น `deepseek-v4-pro`
4. Save แล้วรอ deploy เปิด `/api/ai/status` ดู `"ready":true` และ `"provider":"deepseek"` แล้วเข้าเมนู **Team AI**

ถ้าอยากกลับไปใช้ Gemini ให้ลบ `AI_PROVIDER` (หรือตั้งเป็นค่าอื่นที่ไม่ใช่ `deepseek`) แล้ว deploy ใหม่

Team AI อ่านเฉพาะข้อมูลบอร์ด (การบ้าน ประกาศ โพสต์ สมาชิก อีเวนต์ บันทึกทีม) ไม่ได้แก้ไขข้อมูลในบอร์ดเอง และไม่ส่งข้อความแชทส่วนตัวไปให้โมเดล

## ขึ้นออนไลน์

**GitHub Pages ใช้ไม่ได้กับโปรเจกต์นี้** เพราะ Pages เสิร์ฟได้แค่ไฟล์ static แต่แอปนี้ต้องรัน Node server และมีฐานข้อมูล

### Render (มี `render.yaml` ให้แล้ว)

1. เข้า https://render.com ล็อกอินด้วยบัญชี GitHub
2. กด **New → Blueprint** เลือก repo นี้
3. กด **Apply** แล้วรอ build
4. จะได้ลิงก์ `https://<ชื่อ>.onrender.com`

`render.yaml` ตั้งค่าบริการ web service ไว้ให้แล้ว ส่วนฐานข้อมูลใช้ Supabase ตามหัวข้อด้านบน (บล็อก `databases` เดิมของ Render ยังเก็บไว้ในไฟล์เพื่อไม่ให้ Blueprint ลบฐานข้อมูลเก่าทิ้ง — เปลี่ยน `DATABASE_URL` ใน Render เป็นของ Supabase เอง)

หมายเหตุ: PostgreSQL แพลนฟรีของ Render มีอายุจำกัด (ประมาณ 30 วัน) จึงย้ายมาใช้ Supabase และ Render ไม่รองรับ IPv6 ต้องใช้ Session pooler ของ Supabase (พอร์ต 5432) เท่านั้น

## หมายเหตุเรื่องความปลอดภัย

บอร์ดไม่ได้มีระบบล็อกอิน ใครมีลิงก์ก็แก้ไขได้ เหมาะกับใช้ในทีมเล็กหรือเครื่องในวงแลน หากจะใช้กับข้อมูลสำคัญ ควรเพิ่มระบบยืนยันตัวตนก่อน
