import { useEffect, useRef, useState } from 'react'
import type { Ctx } from '../ui'
import { SectionHead } from '../ui'
import type { NotificationsApi } from '../notifications'
import type { GoogleUser } from '../useAuth'
import { loadGoogleScript } from '../useAuth'

export const APP_VERSION = 'UP 6.1.7'

interface Release {
  ver: string
  date: string
  title: string
  items: string[]
}

/** Full update history, from the first version to the latest. */
export const RELEASES: Release[] = [
  {
    ver: 'UP 6.1.7',
    date: '26 ธ.ค. 2026',
    title: 'เพิ่มเวลา “ออนไลน์ล่าสุด …” ในหน้า Members',
    items: [
      'การ์ดสมาชิกที่ออฟไลน์ในหน้า Members แสดงเวลาที่ออนไลน์ล่าสุด เช่น “⚪ Offline · ออนไลน์ล่าสุด 3 ชั่วโมงที่แล้ว”',
      'ใช้รูปแบบเวลาเดียวกับหน้าโปรไฟล์และแชท และอัปเดตเองทุก 30 วินาที',
      'ถ้ายังไม่มีข้อมูลเวลาของคนนั้น จะแสดง “⚪ Offline” เหมือนเดิม',
      'เปลี่ยนเลขเวอร์ชันเป็น UP 6.1.7',
    ],
  },
  {
    ver: 'UP 6.1.6',
    date: '26 ธ.ค. 2026',
    title: 'ถาม “แน่ใจไหม?” ก่อนลบทุกปุ่ม',
    items: [
      'ทุกปุ่มลบจะขึ้นกล่องถาม “แน่ใจไหม?” ก่อนลบ กดแล้วไม่ลบทันทีอีกต่อไป',
      'ใช้กล่องยืนยันเดียวกันทั้งเว็บ เป็นภาษาไทย ใช้ได้ทั้งคอมและมือถือ',
      'ปุ่ม “ยกเลิก” ถูกเลือกไว้ก่อน จึงกด Enter หรือกด Esc หรือคลิกนอกกล่องเพื่อยกเลิกได้ทันที',
      'ครอบคลุมปุ่มลบทั้ง 7 จุด: ข้อความแชท โพสต์ ประกาศ การบ้าน ไฟล์ คลังเก็บงาน และอีเวนต์ในปฏิทิน',
      'แชทและปฏิทินเคยลบได้ทันทีไม่ถาม ตอนนี้ถามก่อนแล้ว',
      'เปลี่ยนเลขเวอร์ชันเป็น UP 6.1.6',
    ],
  },
  {
    ver: 'UP 6.1.5',
    date: '24 ธ.ค. 2026',
    title: 'เตือนโพสต์งานซ้ำใน Homework + คอมเมนต์ใช้ระบบเดียวกันทุกหน้า',
    items: [
      'หน้า Homework เพิ่มระบบตรวจจับโพสต์ซ้ำก่อนเผยแพร่: ถ้าชื่องานหรือรายละเอียดคล้ายงานเดิมใน 30 วันล่าสุด จะขึ้นเตือน “พบโพสต์ที่อาจซ้ำ” พร้อมปุ่ม “เปิดดูโพสต์เดิม” และ “ยืนยันโพสต์ใหม่”',
      'คอมเมนต์ใน Announcements ใช้ระบบเดียวกับคอมเมนต์ในโพสต์ Community: ถูกย่อไว้ก่อน กด “ดูความคิดเห็น (N)” เพื่อขยาย และกด “ซ่อนความคิดเห็น” เพื่อย่อกลับ',
      'คอมเมนต์ใน Announcements รองรับการตอบกลับ รูปภาพ และ GIF (ปุ่ม GIF + วางลิงก์) เหมือนคอมเมนต์ในโพสต์',
      'ลิงก์ในคำอธิบาย แชท และคอมเมนต์ทุกกดเปิดได้ และลิงก์ยาวถูกย่อให้แสดงแค่โดเมน + ส่วนท้าย พร้อม tooltip ที่อยู่เต็ม',
      'ยกเลิกการเตือนคอมเมนต์ซ้ำก่อนส่ง (ไม่ได้อยู่ในรอบนี้) ระบบเตือนโพสต์ซ้ำใช้เฉพาะหน้า Homework',
      'เปลี่ยนเลขเวอร์ชันเป็น UP 6.1.5',
    ],
  },
  {
    ver: 'UP 6.1',
    date: '24 ธ.ค. 2026',
    title: 'เข้าสู่ระบบด้วย Google (ผูกกับไอดีเดิม)',
    items: [
      'ผู้ใช้ใหม่ยังใช้งานได้ทันทีโดยไม่ต้องล็อกอิน ระบบสร้าง User ID ให้อัตโนมัติเหมือนเดิม',
      'หน้าตั้งค่าเพิ่มการ์ด “บัญชี Google” กดปุ่ม Google เพื่อผูกบัญชีกับ User ID เดิม',
      'หลังผูกแล้ว User ID เลขสมาชิก โพสต์ คอมเมนต์ งาน และไฟล์ยังเป็นของเดิม ไม่มีการสร้างบัญชีใหม่',
      'เปิดเว็บจากอุปกรณ์หรือเบราว์เซอร์อื่นด้วยบัญชี Google เดียวกัน จะได้ User ID เดิมและเห็นข้อมูลเดิม',
      'กด “ออกจากระบบ Google” เพื่อเอาบัญชีออกจากอุปกรณ์นี้ (ข้อมูลและ User ID ยังอยู่เหมือนเดิม)',
    ],
  },
  {
    ver: 'UP 6.0',
    date: '23 ธ.ค. 2026',
    title: 'ย่อความคิดเห็น + ลิงก์ยาวอ่านง่าย',
    items: [
      'คอมเมนต์ในโพสต์ถูกย่อไว้ก่อน ต้องกด “ดูความคิดเห็น (N)” เพื่อขยาย และกด “ซ่อนความคิดเห็น” เพื่อย่อกลับ',
      'คำอธิบายโพสต์ ประกาศ และโปรไฟล์ย่อด้วยปุ่ม “อ่านต่อ / ย่อ” เมื่อยาวเกินที่กำหนด',
      'ลิงก์ในคำอธิบาย แชท และคอมเมนต์กดเปิดได้ และลิงก์ยาวจะถูกย่อให้แสดงแค่โดเมน + ส่วนท้าย พร้อม tooltip ที่อยู่เต็ม',
      'คอมเมนต์ในโพสต์รองรับ GIF (ปุ่ม GIF + วางลิงก์ gif)',
      'แชทแสดง “✓✓ อ่านแล้ว: ชื่อ” ให้ทุกคนเห็นว่าใครอ่านแล้ว',
      'เพิ่มช่องไฟระหว่างปุ่ม “ดูความคิดเห็น” กับกล่องพิมพ์คอมเมนต์ เพื่อไม่ให้ชิดเกินไป',
    ],
  },
  {
    ver: 'UP 5.9',
    date: '21 ธ.ค. 2026',
    title: 'สกิน HANGYON SNK — ฟ้าอ่อน หมึกดำ แดงอิฐ',
    items: [
      'เพิ่มสกินใหม่ HANGYON SNK (ชื่อเดิม Ember Reef): พื้นหลังสีฟ้าอ่อน แผงข้างสีน้ำเงินหมึกดำ ปุ่มและการเน้นสีแดงอิฐ',
      'เพิ่มภาพตัวละครและสติกเกอร์ประจำสกิน: โลโก้แบรนด์ รูป hero การ์ด แผ่นโน้ตการบ้าน ป้ายข่าว และภาพสถานะว่าง',
      'สกินใช้ได้ทั้งหน้าจอคอมและมือถือ และไม่เปลี่ยนข้อมูลหรือเลย์เอาต์ของบอร์ด',
    ],
  },
  {
    ver: 'UP 5.8',
    date: '20 ธ.ค. 2026',
    title: 'Ronin Red — Japanese Dark Editorial',
    items: [
      'ออกแบบสกิน Ronin Red ใหม่ทั้งชุด: หมึกดำ แดงเลือด กระดาษวาชิ และทองหม่น พร้อมลวดลายญี่ปุ่น (พระอาทิตย์แดง ภูเขาฟูจิ คลื่นเซย์งาเฮีย ตราประทับแดง น้ำหมึกซูมิ)',
      'แต่ละหน้าหน้าตาแยกกัน: Home ภาพยนตร์ญี่ปุ่น, Homework กระดานไม้, Announcements ม้วนคัมภีร์, Community นิตยสาร, Chat เลานจ์ญี่ปุ่นโทนดำ, Calendar ปฏิทินกระดาษ, Profile บัตรประจำตัวโรนิน, Members ทะเบียนตระกูล, Files คลังเอกสาร, Notifications ตราประทับแดง',
      'เพิ่มฟอนต์ภาษาไทยที่อ่านง่าย (IBM Plex Sans Thai / Noto Serif Thai) คู่กับฟอนต์ Editorial (Cormorant Garamond, Shippori Mincho, Space Mono)',
    ],
  },
  {
    ver: 'UP 5.7',
    date: '20 ธ.ค. 2026',
    title: 'แจ้งเตือนเวอร์ชันใหม่ + เปลี่ยนชื่อบัญชีทดสอบเดิม',
    items: [
      'เมื่อมีเวอร์ชันใหม่อัพโหลดขึ้นเซิร์ฟเวอร์ หน้าเว็บที่เปิดค้างไว้จะมีแถบ “มีเวอร์ชันใหม่แล้ว · รีหน้าเพื่ออัปเดต” ให้กดรีหน้าโหลดเวอร์ชันล่าสุด',
      'บัญชีทดสอบเดิม (Checker, presence-probe, probe-team, ProbeA, ProbeB, probe-3k9q, probe-bulletin-7f3k9q) ถูกเปลี่ยนชื่อขึ้นต้นว่า “System test build” พร้อมระบุหน้าที่ในโปรไฟล์แล้ว',
      'บัญชีผู้ใช้จริง (เช่น s4ytvnnn, GUEST, Mai, Peem) ไม่ถูกเปลี่ยนชื่อ',
    ],
  },
  {
    ver: 'UP 5.6',
    date: '20 ธ.ค. 2026',
    title: 'ออนไลน์ตรงกันระหว่าง Browser กับ PWA',
    items: [
      'แอปที่ติดตั้ง (PWA) เปิดบอร์ดเดียวกับลิงก์ที่ใช้ติดตั้ง จำบอร์ดล่าสุดของเครื่อง และส่ง ?b= ไปกับ manifest',
      'เซิร์ฟเวอร์ตัดคนที่แอปถูกพักหรือปิดออกจากรายการออนไลน์ภายในไม่เกิน 2 นาที และปิดแอปแล้วออฟไลน์ทันที',
      'ลดการนับคนซ้ำเมื่อเปิดหลายแท็บหรือหลายอุปกรณ์ (นับตาม user id และชื่อ)',
    ],
  },
  {
    ver: 'UP 5.5',
    date: '20 ธ.ค. 2026',
    title: 'แยกบอทออกจากผู้ใช้จริง',
    items: [
      'บัญชีที่ตั้งชื่อขึ้นต้นว่า “System test build” จะมีป้าย BOT และบอกหน้าที่ให้เห็นในหน้าสมาชิกกับโปรไฟล์',
      'ตอนตั้งชื่อมีคำแนะนำให้ระบบทดสอบตั้งชื่อแบบนี้ และใส่หน้าที่ไว้ใน Bio',
    ],
  },
  {
    ver: 'UP 5.4',
    date: '20 ธ.ค. 2026',
    title: 'สถานะออนไลน์บนมือถือแม่นขึ้น',
    items: [
      'มือถือปิดจอหรือสลับแอปแล้วกลับมา ระบบจะต่อสัญญาณใหม่ทันที สถานะออนไลน์และข้อมูลจึงตรงกับคนอื่น',
      'เพิ่มการเช็กสัญญาณทุก 15 วินาที ถ้าสัญญาณขาดจะต่อใหม่อัตโนมัติ ไม่ค้างเป็นสถานะเก่า',
    ],
  },
  {
    ver: 'UP 5.3',
    date: '20 ธ.ค. 2026',
    title: 'สกิน Ronin Red ใหม่',
    items: [
      'แยกสกินออกจากเลย์เอาต์: สกินเปลี่ยนแค่สี พื้นหลัง ขอบ และเงา ไม่แตะระยะห่าง ขนาดปุ่ม หรือเลย์เอาต์',
      'Ronin Red ใช้โทนครีมกระดาษ หมึกดำ แดงชู และทองเก่า พร้อมตราประทับตัวอักษรญี่ปุ่น',
      'ลดเส้นขอบหนาและเงาแข็ง เป็นเส้นบางและเงานุ่ม อ่านง่ายทุกหน้า',
      'สลับ Classic ↔ Ronin Red ได้โดยขนาดกล่องและตำแหน่งทุกหน้าไม่ขยับ',
    ],
  },
  {
    ver: 'UP 5.2',
    date: '19 ธ.ค. 2026',
    title: 'แจ้งเตือนเข้ามือถือ + ทำแล้วเฉพาะคน',
    items: [
      'แจ้งเตือนแบบพุชเข้ามือถือ/คอมได้แม้ปิดแอป (กดอนุญาตในแอป; บน iPhone ต้องติดตั้งแอปไว้ที่หน้าจอโฮมก่อน)',
      'กด “ทำแล้ว” แล้วงานจะถูกขีดเฉพาะของคนที่กด คนอื่นจะยังเห็นงานปกติ แต่เห็นชื่อคนที่ทำแล้วและกดดูโปรไฟล์ได้',
    ],
  },
  {
    ver: 'UP 5.1',
    date: '19 ธ.ค. 2026',
    title: 'ลิงก์ของตัวเอง + เครดิตผู้พัฒนา',
    items: [
      'หน้าตอนตั้งชื่อมีปุ่ม “สร้างลิงก์แยกของฉันเอง” ตั้งชื่อลิงก์เองหรือให้ระบบสุ่มให้ก็ได้',
      'ลิงก์ใหม่ที่สร้างจะเป็นของคนนั้นคนเดียว (เจ้าของลิงก์) และข้อมูลไม่ปนกับบอร์ดอื่น',
      'เปลี่ยนลิงก์หลักของบอร์ดเป็นลิงก์ใหม่ ข้อมูลเดิมย้ายตามมาครบ (ลิงก์เก่ายังเปิดได้)',
      'ย้ายช่องทางติดต่อผู้พัฒนาไปไว้ล่างสุดของหน้าตั้งค่าแบบเครดิต',
    ],
  },
  {
    ver: 'UP 5.0',
    date: '19 ธ.ค. 2026',
    title: 'จัดระเบียบกระดาน + สกินใหม่',
    items: [
      'เพิ่มหน้าการแจ้งเตือนแยก และแถบแจ้งเตือนในมือถือ',
      'ถามครั้งแรกว่าให้เปิดการแจ้งเตือนไหม',
      'หน้าการบ้านมีปุ่ม “ทำแล้ว” และแสดงในโปรไฟล์ของคนนั้น',
      'แชทแสดงสถานะ “ส่งแล้ว / อ่านแล้ว”',
      'หน้าสมาชิกแสดงทุกคนที่เคยเข้าบอร์ด ไม่ใช่แค่คนที่โพสต์',
      'ปักหมุดแยกแท็บต่างหาก และปักได้เฉพาะเจ้าของลิงก์',
      'โพสต์ล่าสุดขึ้นก่อนเสมอ',
      'แถบข้างล่างมีเลขบอกจำนวนกิจกรรมใหม่ (ข้อความ โพสต์ การบ้าน)',
      'เพิ่มเมนูตั้งค่า ประวัติอัพเดท และช่องทางติดต่อผู้พัฒนา',
      'เพิ่มสกินใหม่ Ronin Red (แดง-ดำ-กระดูก ตามภาพโปสเตอร์)',
    ],
  },
  {
    ver: 'UP 4.0',
    date: '17 ธ.ค. 2026',
    title: 'สกินและระบบแจ้งเตือน',
    items: [
      'ระบบสกิน: Classic Bulletin, Library Press, Curious Editorial และเลือกสกินเองได้',
      'ระฆังแจ้งเตือนเมื่อมีข้อความหรือโพสต์ใหม่',
      'เด้ง Toast และกดจากการแจ้งเตือนไปเปิดแชท/โพสต์ได้ทันที',
      'เปิดการแจ้งเตือนเดสก์ท็อปได้เมื่อแท็บถูกซ่อน',
    ],
  },
  {
    ver: 'UP 3.0',
    date: '16 ธ.ค. 2026',
    title: 'โซเชียลครบชุด',
    items: [
      'หน้าแชท: แชททั้งทีม, แชทส่วนตัว, ส่งรูป ไฟล์ และข้อความเสียง',
      'หน้าโปรไฟล์: รูปประจำตัว คำแนะนำตัว และตั้งค่าความเป็นส่วนตัว',
      'ชุมชน: แยกประเภท งาน / เล่น, ถูกใจ, คอมเมนต์, ตอบกลับ',
      'แก้/ลบได้เฉพาะเจ้าของโพสต์',
      'อัปโหลดไฟล์ได้ถึง 25 MB',
    ],
  },
  {
    ver: 'UP 2.0',
    date: '15 ธ.ค. 2026',
    title: 'เปลี่ยนเป็น Team Bulletin Board',
    items: [
      'หน้าการบ้านแบบแผ่นโน้ตติดบอร์ด (เลยกำหนดแล้วจะไหม้และเก็บเข้าคลัง)',
      'ประกาศ สำคัญ/ด่วน, ปฏิทินทีม, คลังไฟล์ และคลังเก็บย้อนหลัง',
      'โน้ตทีมที่ทุกคนแก้ร่วมกันได้',
      'ติดตั้งเป็นแอปบนมือถือ/คอมพิวเตอร์ (PWA)',
    ],
  },
  {
    ver: 'UP 1.0',
    date: '13 ธ.ค. 2026',
    title: 'จุดเริ่มต้น',
    items: [
      'เริ่มสร้าง Team To-do Board',
      'รายการงานทีมแบบเรียลไทม์ผ่าน WebSocket',
      'ตั้งชื่อบอร์ดได้ และเก็บข้อมูลถาวรด้วย Postgres',
    ],
  },
]

export function Settings({
  ctx,
  notify,
  onOpenSkin,
  clientId,
  configured,
  googleUser,
  authBusy,
  onCredential,
  onSignOut,
}: {
  ctx: Ctx
  notify: NotificationsApi
  onOpenSkin: () => void
  clientId: string
  configured: boolean
  googleUser: GoogleUser | null
  authBusy: boolean
  onCredential: (credential: string) => void
  onSignOut: () => void
}) {
  const { board, members, me, userId } = ctx
  const ownerName =
    board.ownerId && board.ownerId === userId
      ? me
      : (board.members || []).find((m) => m.id === board.ownerId)?.name ||
        Object.values(board.profiles || {}).find((p) => p.userId === board.ownerId)?.name ||
        members.find((m) => m.id === board.ownerId)?.name ||
        ''
  const isOwner = Boolean(board.ownerId && board.ownerId === userId)
  const perm = notify.permission
  const canUseDesktop = perm !== 'unsupported' && perm !== 'denied'

  const googleBtnRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef(onCredential)
  onCredentialRef.current = onCredential
  const [googleErr, setGoogleErr] = useState('')
  useEffect(() => {
    if (!configured || !clientId || !googleBtnRef.current) return
    let cancelled = false
    setGoogleErr('')
    loadGoogleScript()
      .then(() => {
        if (cancelled || !googleBtnRef.current) return
        try {
          window.google?.accounts?.id?.initialize({
            client_id: clientId,
            callback: (resp: any) => {
              if (resp?.credential) onCredentialRef.current(resp.credential)
            },
            auto_select: false,
          })
          // Clear previous button
          if (googleBtnRef.current) googleBtnRef.current.innerHTML = ''
          window.google?.accounts?.id?.renderButton(googleBtnRef.current, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            locale: 'th',
          })
        } catch (e: any) {
          setGoogleErr(e?.message || 'โหลดปุ่ม Google ไม่สำเร็จ')
        }
      })
      .catch(() => {
        if (!cancelled) setGoogleErr('โหลด Google ไม่สำเร็จ')
      })
    return () => {
      cancelled = true
    }
  }, [configured, clientId])

  return (
    <div className="settings-page">
      <SectionHead title="⚙️ Settings" sub="ข้อมูลอัพเดททั้งหมดตั้งแต่เริ่มสร้าง วิธีติดต่อผู้พัฒนา และการตั้งค่าด่วน">
        <span className="version-badge">เวอร์ชันปัจจุบัน · {APP_VERSION}</span>
      </SectionHead>

      <div className="settings-grid">
        <section className="card settings-card">
          <div className="card-head">
            <h3>👑 เจ้าของลิงก์</h3>
          </div>
          <p className="settings-owner">
            {ownerName ? (
              <>
                <strong>{ownerName}</strong>
                {isOwner ? <span className="tag you">YOU</span> : null}
              </>
            ) : (
              <strong>ยังไม่มีเจ้าของ</strong>
            )}
          </p>
          <p className="muted">
            คนแรกที่เปิดลิงก์บอร์ดนี้จะเป็นเจ้าของลิงก์ สมาชิกทั่วไปปักหมุดโพสต์หรือประกาศไม่ได้ มีเพียงเจ้าของลิงก์เท่านั้นที่ปักหมุดได้
          </p>
        </section>

        <section className="card settings-card">
          <div className="card-head">
            <h3>🔔 การแจ้งเตือน</h3>
          </div>
          <p className="muted">
            {notify.desktopOn
              ? 'เปิดอยู่ · ระบบจะแจ้งเตือนเมื่อมีข้อความ โพสต์ หรือการบ้านใหม่'
              : perm === 'denied'
                ? 'เบราว์เซอร์บล็อกการแจ้งเตือนอยู่ · เปิดได้ในการตั้งค่าเบราว์เซอร์'
                : 'ปิดอยู่ · เปิดเพื่อรับแจ้งเตือนเมื่อแท็บนี้ถูกซ่อน'}
          </p>
          <div className="settings-actions">
            <button
              type="button"
              className={`btn ${notify.desktopOn ? '' : 'primary'}`}
              onClick={notify.toggleDesktop}
              disabled={!canUseDesktop}
            >
              {notify.desktopOn ? '🔕 ปิดการแจ้งเตือน' : '🔔 เปิดการแจ้งเตือน'}
            </button>
            <button type="button" className="btn" onClick={onOpenSkin}>
              🎨 เปลี่ยนสกิน
            </button>
          </div>
        </section>
      </div>

      <section className="card settings-card">
        <div className="card-head">
          <h3>🔐 บัญชี Google</h3>
        </div>
        {!configured ? (
          <p className="muted">
            ยังไม่ได้ตั้งค่า Google Client ID บนเซิร์ฟเวอร์ ผู้ดูแลต้องตั้งค่า environment variable GOOGLE_CLIENT_ID จึงจะใช้ได้
          </p>
        ) : googleUser ? (
          <div className="google-linked">
            {googleUser.picture ? (
              <img src={googleUser.picture} alt="" className="google-avatar" />
            ) : null}
            <div>
              <strong>{googleUser.name || googleUser.email}</strong>
              <p className="muted" style={{ margin: 0 }}>{googleUser.email}</p>
              <p className="muted" style={{ margin: 0 }}>ผูกกับบัญชีนี้แล้ว · เปิดผ่านอุปกรณ์อื่นด้วย Google ได้</p>
            </div>
            <div className="settings-actions" style={{ marginTop: 12 }}>
              <button type="button" className="btn" onClick={onSignOut}>
                ออกจากระบบ Google
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="muted">
              ผูกบัญชี Google กับ User ID เดิมนี้ เพื่อเปิดใช้งานบนอุปกรณ์หรือเบราว์เซอร์อื่นได้โดยไม่สูญเสียข้อมูล
            </p>
            {authBusy ? <p className="muted">กำลังตรวจสอบบัญชี…</p> : null}
            <div ref={googleBtnRef} className="google-btn-wrap" />
            {googleErr ? <p className="muted">{googleErr}</p> : null}
          </>
        )}
      </section>

      <section className="card release-card">
        <div className="card-head">
          <h3>🗂 ประวัติการอัพเดท</h3>
          <span className="muted">เริ่มนับที่ UP 1.0 → {APP_VERSION}</span>
        </div>
        <ol className="release-list">
          {[...RELEASES].reverse().map((r) => (
            <li key={r.ver} className={`release ${r.ver === APP_VERSION ? 'current' : ''}`}>
              <div className="release-rail" aria-hidden="true">
                <span className="release-dot" />
              </div>
              <div className="release-body">
                <div className="release-top">
                  <strong className="release-ver">{r.ver}</strong>
                  <span className="release-date">{r.date}</span>
                  {r.ver === APP_VERSION ? <span className="tag you">LATEST</span> : null}
                </div>
                <h4>{r.title}</h4>
                <ul>
                  {r.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <footer className="dev-credit">
        <span>ติดต่อผู้พัฒนา</span>
        <strong>Dev. and Peem</strong>
        <a href="https://instagram.com/peem_pakapon03" target="_blank" rel="noreferrer">
          IG: peem_pakapon03
        </a>
      </footer>
    </div>
  )
}
