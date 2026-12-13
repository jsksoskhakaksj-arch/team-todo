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

## ฐานข้อมูล

ตั้งค่า environment variable `DATABASE_URL` เป็น connection string ของ PostgreSQL เช่น

```
postgresql://user:password@host:5432/dbname?sslmode=require
```

เซิร์ฟเวอร์จะสร้างตารางให้เองตอนเริ่ม

```sql
create table if not exists boards (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
```

แต่ละบอร์ดเก็บเป็นหนึ่งแถว (`id` = รหัสบอร์ด, `data` = งานและโน้ตทั้งหมด) ถ้าฐานเชื่อมไม่ได้ เซิร์ฟเวอร์จะกลับไปใช้ไฟล์ JSON

## หลายบอร์ด

บอร์ดอ้างอิงจากค่า `b` ในลิงก์ ค่าเริ่มต้นคือ `team`

- `/?b=team` บอร์ดหลัก
- `/?b=marketing` อีกบอร์ดแยกข้อมูลกัน

## ขึ้นออนไลน์

**GitHub Pages ใช้ไม่ได้กับโปรเจกต์นี้** เพราะ Pages เสิร์ฟได้แค่ไฟล์ static แต่แอปนี้ต้องรัน Node server และมีฐานข้อมูล

### Render (มี `render.yaml` ให้แล้ว)

1. เข้า https://render.com ล็อกอินด้วยบัญชี GitHub
2. กด **New → Blueprint** เลือก repo นี้
3. กด **Apply** แล้วรอ build
4. จะได้ลิงก์ `https://<ชื่อ>.onrender.com`

`render.yaml` สร้างทั้ง web service และ PostgreSQL ให้ และส่ง `DATABASE_URL` เข้า service เอง

หมายเหตุ: PostgreSQL แพลนฟรีของ Render มีอายุจำกัด (ประมาณ 30 วัน) ถ้าต้องการอยู่ยาวให้ใช้ Neon, Supabase หรือ Render Postgres แบบเสียเงิน แล้วเอา connection string มาใส่ `DATABASE_URL`

## หมายเหตุเรื่องความปลอดภัย

บอร์ดไม่ได้มีระบบล็อกอิน ใครมีลิงก์ก็แก้ไขได้ เหมาะกับใช้ในทีมเล็กหรือเครื่องในวงแลน หากจะใช้กับข้อมูลสำคัญ ควรเพิ่มระบบยืนยันตัวตนก่อน
