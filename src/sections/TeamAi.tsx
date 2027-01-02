import { useCallback, useEffect, useRef, useState } from 'react'
import type { Ctx } from '../ui'
import { SectionHead } from '../ui'
import { DiscordMarkdown } from '../DiscordMarkdown'
import { idLinkOf, nameOfId } from '../types'
import { subscribeAiTool } from '../aiToolBridge'

type Mode = 'duplicates' | 'homework' | 'chat' | 'organizer' | 'announcement'
type ChatMsg = { role: 'user' | 'ai'; text: string }
type AiStatus = { ready: boolean; provider?: string; model: string; free: boolean; storage: string }

const TOOLS: { id: Mode; icon: string; title: string; desc: string }[] = [
  { id: 'duplicates', icon: '🧐', title: 'Scope & Clarity Reviewer', desc: 'ตรวจชื่องาน/ประกาศก่อนโพสต์ว่าขาดข้อมูลสำคัญไหม เช่น ไม่มีวันส่ง ไม่ระบุคนรับ เงื่อนไขคลุมเครือ' },
  { id: 'homework', icon: '📚', title: 'Homework Summary', desc: 'สรุปการบ้านที่ต้องส่ง งานค้าง และกำหนดส่ง โดยอ้างอิงข้อมูลจริงในบอร์ด' },
  { id: 'chat', icon: '💬', title: 'AI Chat', desc: 'สนทนาและตอบคำถามเกี่ยวกับข้อมูลในห้องเรียน/บอร์ด โดยใช้ข้อมูลจริงในระบบ' },
  { id: 'organizer', icon: '🗂️', title: 'Task Organizer', desc: 'วิเคราะห์และเสนอว่าควรจัดลำดับงานอย่างไร เพื่อให้จัดการงานได้ง่ายขึ้น' },
  { id: 'announcement', icon: '📣', title: 'Announcement Writer', desc: 'ช่วยร่างประกาศให้สมาชิกตรวจสอบและแก้ไขก่อนเผยแพร่' },
]

const CHAT_GREETING = 'ไง! My Bro พร้อมช่วยแล้ว 🤙 ถามเรื่องการบ้าน ประกาศ งานในบอร์ด หรือจะให้ช่วยคิดอะไรก็ได้เลย'

const chatStorageKey = (boardId: string) => `team-ai-chat:${boardId}`

function loadChatMessages(boardId: string): ChatMsg[] {
  try {
    const raw = localStorage.getItem(chatStorageKey(boardId))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as ChatMsg[]
    }
  } catch {
    /* ignore broken storage */
  }
  return [{ role: 'ai', text: CHAT_GREETING }]
}

function saveChatMessages(boardId: string, msgs: ChatMsg[]) {
  try {
    localStorage.setItem(chatStorageKey(boardId), JSON.stringify(msgs.slice(-50)))
  } catch {
    /* ignore storage errors */
  }
}

const PERSONA_POINTS = [
  'ฉลาด ขี้เล่น ปั่น และแสดงออกชัด',
  'มีความเห็นของตัวเอง กล้าเถียงเมื่อจำเป็น',
  'ตลกได้ แต่รู้กาลเทศะ ไม่ยัดมุกทุกประโยค',
  'ความถูกต้องของข้อมูลมาก่อนบุคลิกเสมอ',
  'ไม่ใช่พนักงานบริการ ไม่ทวนคำถามหรือปิดท้ายซ้ำ ๆ',
]

async function askAi(
  boardId: string,
  mode: Mode,
  prompt: string,
  extra?: { text?: string; action?: 'review' | 'rewrite'; history?: ChatMsg[] },
): Promise<string> {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      boardId,
      mode,
      prompt,
      text: extra?.text,
      action: extra?.action,
      history: extra?.history,
    }),
  })
  let data: any = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) throw new Error(data?.message || data?.error || 'เรียก Team AI ไม่สำเร็จ')
  return String(data?.text || '')
}

export function TeamAi({ ctx }: { ctx: Ctx }) {
  const boardId = ctx.board.id
  const [status, setStatus] = useState<AiStatus | null>(null)
  const [tool, setTool] = useState<Mode>('duplicates')

  // The NPC long-press menu can pick a tool for us.
  useEffect(() => subscribeAiTool((id) => setTool(id)), [])
  const [results, setResults] = useState<Partial<Record<Mode, string>>>({})
  const [errors, setErrors] = useState<Partial<Record<Mode, string>>>({})
  const [busy, setBusy] = useState<Mode | null>(null)
  const [copied, setCopied] = useState<Mode | null>(null)

  const [reviewText, setReviewText] = useState('')
  const [rewritten, setRewritten] = useState('')
  const [rewriteErr, setRewriteErr] = useState('')
  const [rewriting, setRewriting] = useState(false)
  const [rewriteCopied, setRewriteCopied] = useState(false)
  const [topic, setTopic] = useState('')

  const [messages, setMessages] = useState<ChatMsg[]>(() => loadChatMessages(boardId))
  const messagesRef = useRef<ChatMsg[]>(messages)
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])
  const [chatInput, setChatInput] = useState('')
  const chatLogRef = useRef<HTMLDivElement | null>(null)

  // Linked alternate id: AI chat can be shared between both accounts.
  const link = idLinkOf(ctx.board, ctx.userId)
  const altId = link?.otherId || ''
  const altName = altId ? nameOfId(ctx.board, altId, ctx.members) : ''
  const [shareAi, setShareAi] = useState(true)
  const [aiLoaded, setAiLoaded] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((d) => {
        if (alive) setStatus(d)
      })
      .catch(() => {
        if (alive) setStatus({ ready: false, provider: '', model: '', free: true, storage: '' })
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (tool !== 'chat') return
    const el = chatLogRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy, tool])

  useEffect(() => {
    saveChatMessages(boardId, messages)
  }, [boardId, messages])

  // Load the shared AI chat when this account is linked to another id.
  useEffect(() => {
    let alive = true
    setAiLoaded(false)
    if (!altId) {
      setAiLoaded(true)
      return
    }
    fetch(
      `/api/ai-chat?b=${encodeURIComponent(boardId)}&userId=${encodeURIComponent(ctx.userId)}&altId=${encodeURIComponent(altId)}`,
    )
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return
        const shared = Boolean(d && d.linked && d.shared !== false)
        setShareAi(shared)
        if (shared && Array.isArray(d.messages) && d.messages.length) {
          // Keep the richer local history when the server copy is stale, so
          // AI replies that never reached the server are not wiped out.
          setMessages((prev) => (d.messages.length > prev.length ? (d.messages as ChatMsg[]) : prev))
        }
        setAiLoaded(true)
      })
      .catch(() => {
        if (alive) setAiLoaded(true)
      })
    return () => {
      alive = false
    }
  }, [boardId, ctx.userId, altId])

  const sharedActive = Boolean(altId) && shareAi && aiLoaded

  const persistShared = useCallback((toSave: ChatMsg[]) => {
    if (!sharedActive) return
    fetch('/api/ai-chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ boardId, userId: ctx.userId, altId, shared: true, messages: toSave }),
    }).catch(() => {
      /* offline: local copy still has the messages */
    })
  }, [sharedActive, boardId, ctx.userId, altId])

  const sharedActiveRef = useRef(sharedActive)
  const persistSharedRef = useRef(persistShared)
  useEffect(() => {
    sharedActiveRef.current = sharedActive
    persistSharedRef.current = persistShared
  })

  // While sharing is on, every change is saved for both linked accounts.
  useEffect(() => {
    if (!sharedActive) return
    const timer = window.setTimeout(() => {
      persistShared(messages)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [sharedActive, messages, persistShared])

  // Flush any pending shared save when the component unmounts.
  useEffect(() => {
    return () => {
      if (!sharedActiveRef.current) return
      persistSharedRef.current(messagesRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleShare = (on: boolean) => {
    setShareAi(on)
    if (!altId) return
    fetch('/api/ai-chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ boardId, userId: ctx.userId, altId, shared: on, messages }),
    }).catch(() => {
      /* offline: the switch is kept for this session */
    })
  }

  const ready = status?.ready === true

  const run = async (mode: Mode, prompt = '') => {
    if (busy) return
    setBusy(mode)
    setErrors((e) => ({ ...e, [mode]: '' }))
    try {
      const extra = mode === 'duplicates' ? { text: reviewText, action: 'review' as const } : undefined
      const text = await askAi(boardId, mode, prompt, extra)
      setResults((r) => ({ ...r, [mode]: text }))
      if (mode === 'duplicates') {
        setRewritten('')
        setRewriteErr('')
      }
    } catch (err: any) {
      setErrors((e) => ({ ...e, [mode]: err?.message || 'เรียก Team AI ไม่สำเร็จ' }))
    } finally {
      setBusy(null)
    }
  }

  const sendChat = async () => {
    const text = chatInput.trim()
    if (!text || busy === 'chat') return
    const next: ChatMsg[] = [...messages, { role: 'user', text }]
    setMessages(next)
    setChatInput('')
    setBusy('chat')
    setErrors((e) => ({ ...e, chat: '' }))
    try {
      const history = next.filter((m) => !(m.role === 'ai' && m.text === CHAT_GREETING)).slice(0, -1).slice(-12)
      const reply = await askAi(boardId, 'chat', text, { history })
      const updated = [...next, { role: 'ai' as const, text: reply }]
      setMessages(updated)
      saveChatMessages(boardId, updated)
      persistShared(updated)
    } catch (err: any) {
      setErrors((e) => ({ ...e, chat: err?.message || 'เรียก Team AI ไม่สำเร็จ' }))
    } finally {
      setBusy(null)
    }
  }

  const runRewrite = async () => {
    if (rewriting || busy || !reviewText.trim()) return
    setRewriting(true)
    setRewriteErr('')
    try {
      const text = await askAi(boardId, 'duplicates', '', { text: reviewText, action: 'rewrite' })
      setRewritten(text)
    } catch (err: any) {
      setRewriteErr(err?.message || 'เรียก Team AI ไม่สำเร็จ')
    } finally {
      setRewriting(false)
    }
  }

  const copyRewrite = async () => {
    try {
      await navigator.clipboard.writeText(rewritten)
      setRewriteCopied(true)
      window.setTimeout(() => setRewriteCopied(false), 1800)
    } catch {
      /* clipboard may be blocked; the text is still on screen */
    }
  }

  const copyText = async (mode: Mode, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(mode)
      window.setTimeout(() => setCopied((c) => (c === mode ? null : c)), 1800)
    } catch {
      /* clipboard may be blocked; the text is still on screen */
    }
  }

  const active = TOOLS.find((t) => t.id === tool) || TOOLS[0]
  const result = results[tool] || ''
  const error = errors[tool] || ''
  const isBusy = busy === tool

  return (
    <div className="tai-page">
      <SectionHead
        title="🤖 Team AI"
        sub="ผู้ช่วย AI อ่านข้อมูลในบอร์ดนี้แล้วช่วยตรวจงาน สรุป และร่างข้อความให้ — ไม่แก้ข้อมูลเอง"
      />

      <div className="tai-status-row">
        {status ? (
          status.ready ? (
            <>
              <span className="tai-pill on">🟢 AI พร้อมใช้งาน · {status.model}</span>
              <span className="tai-pill">
                ฐานข้อมูล: {status.storage === 'postgres' ? 'Postgres / Supabase' : 'ไฟล์ JSON'}
              </span>
              <span className="tai-pill">{status.provider === 'deepseek' ? 'ใช้โมเดล DeepSeek' : 'ใช้โมเดลฟรีของ Gemini'}</span>
            </>
          ) : (
            <>
              <span className="tai-pill off">🔴 ยังไม่ได้ตั้งค่า AI</span>
              {status.storage ? (
                <span className="tai-pill">
                  ฐานข้อมูล: {status.storage === 'postgres' ? 'Postgres / Supabase' : 'ไฟล์ JSON'}
                </span>
              ) : null}
            </>
          )
        ) : (
          <span className="tai-pill">กำลังตรวจสอบสถานะ…</span>
        )}
      </div>

      {status && !status.ready ? (
        <div className="tai-warn" role="status">
          ยังไม่ได้ตั้งค่า <strong>GEMINI_API_KEY</strong> หรือ <strong>DEEPSEEK_API_KEY</strong> — ไปที่ Render → บริการ team-todo → Environment → เพิ่ม{' '}
          <code>GEMINI_API_KEY</code> ด้วยคีย์ฟรีจาก Google AI Studio (aistudio.google.com/apikey) แล้ว deploy ใหม่
          ระบบจะเปิดใช้ Team AI ให้ทันที (ถ้ามีทั้งสองคีย์ ระบบจะใช้ Gemini ก่อน อยากใช้ DeepSeek ให้ตั้ง <code>AI_PROVIDER</code> = <code>deepseek</code>)
        </div>
      ) : null}

      <section className="card tai-persona">
        <div className="tai-persona-top">
          <span className="tai-tag">TEAM AI</span>
          <span className="tai-badge">My Bro</span>
        </div>
        <h3>My Bro</h3>
        <p className="tai-persona-sub">บุคลิกเริ่มต้นของระบบ</p>
        <ul>
          {PERSONA_POINTS.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <div className="tai-sample">
          <span>ตัวอย่าง</span>
          <p>ไง! วันนี้จะให้ช่วยอะไรดี งานกองเป็นภูเขา หรืออยากให้ช่วยเช็กก่อนโพสต์ไหมว่าประกาศนี้ขาดอะไรไป? 😎</p>
        </div>
      </section>

      <div className="card tai-main">
        <div className="card-head">
          <h3>1. เราจะสร้างอะไรบ้าง</h3>
          <small>เลือกเครื่องมือที่ต้องการ</small>
        </div>
        <div className="tai-tools" role="tablist" aria-label="Team AI tools">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tool === t.id}
              className={`tai-tool ${tool === t.id ? 'on' : ''}`}
              onClick={() => setTool(t.id)}
            >
              <span className="tai-tool-ico">{t.icon}</span>
              <strong>{t.title}</strong>
              <small>{t.desc}</small>
            </button>
          ))}
        </div>

        <div className="tai-panel">
          <div className="tai-panel-head">
            <span className="tai-tool-ico">{active.icon}</span>
            <div>
              <h4>{active.title}</h4>
              <p>{active.desc}</p>
            </div>
          </div>

          {tool === 'duplicates' ? (
            <>
              <label className="tai-full">
                <span>เนื้อหาที่ต้องการตรวจสอบ</span>
                <textarea
                  className="tai-review-input"
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  rows={8}
                  placeholder="วางเนื้อหาทั้งหมดที่ต้องการตรวจสอบที่นี่ — เช่น ชื่องาน รายละเอียด ประกาศ หรือข้อความที่จะโพสต์ ระบบจะวิเคราะห์ประเภทเนื้อหาเอง"
                  maxLength={2000}
                />
              </label>
              <div className="tai-actions">
                <button
                  type="button"
                  className="btn primary"
                  disabled={!ready || isBusy || busy !== null || rewriting || !reviewText.trim()}
                  onClick={() => run('duplicates')}
                >
                  {isBusy ? 'กำลังตรวจ…' : '🧐 Review'}
                </button>
                {result ? (
                  <button type="button" className="btn" onClick={() => copyText('duplicates', result)}>
                    {copied === 'duplicates' ? 'คัดลอกแล้ว ✓' : 'คัดลอกผลลัพธ์'}
                  </button>
                ) : null}
              </div>
              <p className="tai-hint">Team AI ตรวจให้ 3 ด้าน: ข้อมูลที่ขาดหาย · จุดที่กำกวม · ขอบเขตงาน/ประกาศ — ไม่แก้ข้อมูลในบอร์ด</p>
            </>
          ) : null}

          {tool === 'homework' ? (
            <div className="tai-actions">
              <button type="button" className="btn primary" disabled={!ready || busy !== null} onClick={() => run('homework')}>
                {isBusy ? 'กำลังสรุป…' : '📚 สรุปการบ้านตอนนี้'}
              </button>
              {result ? (
                <button type="button" className="btn" onClick={() => copyText('homework', result)}>
                  {copied === 'homework' ? 'คัดลอกแล้ว ✓' : 'คัดลอกผลลัพธ์'}
                </button>
              ) : null}
            </div>
          ) : null}

          {tool === 'organizer' ? (
            <div className="tai-actions">
              <button type="button" className="btn primary" disabled={!ready || busy !== null} onClick={() => run('organizer')}>
                {isBusy ? 'กำลังวิเคราะห์…' : '🗂️ วิเคราะห์และจัดลำดับงาน'}
              </button>
              {result ? (
                <button type="button" className="btn" onClick={() => copyText('organizer', result)}>
                  {copied === 'organizer' ? 'คัดลอกแล้ว ✓' : 'คัดลอกผลลัพธ์'}
                </button>
              ) : null}
            </div>
          ) : null}

          {tool === 'announcement' ? (
            <>
              <label className="tai-full">
                <span>หัวข้อหรือใจความของประกาศ *</span>
                <textarea
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  rows={3}
                  placeholder="เช่น แจ้งเลื่อนส่งการบ้านคณิตเป็นวันศุกร์ และนัดติววันพฤหัสเย็นนี้"
                  maxLength={800}
                />
              </label>
              <div className="tai-actions">
                <button
                  type="button"
                  className="btn primary"
                  disabled={!ready || busy !== null || !topic.trim()}
                  onClick={() => run('announcement', topic.trim())}
                >
                  {isBusy ? 'กำลังร่าง…' : '📣 ร่างประกาศ'}
                </button>
                {result ? (
                  <button type="button" className="btn" onClick={() => copyText('announcement', result)}>
                    {copied === 'announcement' ? 'คัดลอกแล้ว ✓' : 'คัดลอกผลลัพธ์'}
                  </button>
                ) : null}
              </div>
              <p className="tai-hint">Team AI ร่างข้อความให้ก่อน สมาชิกตรวจสอบและแก้ไขได้ก่อนนำไปโพสต์ในหน้า Announcements</p>
            </>
          ) : null}

          {tool === 'chat' ? (
            <>
              {altId ? (
                <div className="tai-share-box">
                  <label className="check-row">
                    <input type="checkbox" checked={shareAi} onChange={(e) => toggleShare(e.target.checked)} />
                    <span>
                      ใช้ AI Chat ร่วมกับไอดีที่ผูกไว้ ({altName || altId}) — ประวัติแชทจะตรงกันทั้งสองไอดี · ปิดเพื่อแยกประวัติของแต่ละไอดี
                    </span>
                  </label>
                </div>
              ) : null}
              <div className="tai-chat-log" ref={chatLogRef}>
                {messages.map((m, i) => (
                  <div key={i} className={`tai-msg ${m.role}`}>
                    <DiscordMarkdown text={m.text} />
                  </div>
                ))}
                {isBusy ? <div className="tai-msg ai tai-typing">Team AI กำลังคิด…</div> : null}
              </div>
              <div className="tai-chat-row">
                <textarea
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      sendChat()
                    }
                  }}
                  rows={2}
                  placeholder="ถาม Team AI เรื่องงานในบอร์ด… (Enter ส่ง, Shift+Enter ขึ้นบรรทัดใหม่)"
                  maxLength={2000}
                  disabled={!ready}
                />
                <button type="button" className="btn primary" disabled={!ready || busy !== null || !chatInput.trim()} onClick={sendChat}>
                  {busy === 'chat' ? '…' : 'ส่ง'}
                </button>
              </div>
              <div className="tai-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={busy !== null}
                  onClick={() => {
                    const fresh: ChatMsg[] = [{ role: 'ai', text: CHAT_GREETING }]
                    setMessages(fresh)
                    saveChatMessages(boardId, fresh)
                    persistShared(fresh)
                    setErrors((e) => ({ ...e, chat: '' }))
                  }}
                >
                  ล้างบทสนทนา
                </button>
              </div>
            </>
          ) : null}

          {error ? (
            <div className="tai-error" role="alert">
              ⚠️ {error}
            </div>
          ) : null}

          {tool === 'duplicates' && result ? (
            <div className="tai-actions">
              <button
                type="button"
                className="btn primary"
                disabled={!ready || busy !== null || rewriting || !reviewText.trim()}
                onClick={runRewrite}
              >
                {rewriting ? 'กำลังปรับปรุง…' : '✨ Rewrite / Improve Content'}
              </button>
              {rewritten ? (
                <button type="button" className="btn" onClick={copyRewrite}>
                  {rewriteCopied ? 'คัดลอกแล้ว ✓' : 'คัดลอกเนื้อหาที่ปรับปรุง'}
                </button>
              ) : null}
            </div>
          ) : null}

          {tool === 'duplicates' && rewriteErr ? (
            <div className="tai-error" role="alert">
              ⚠️ {rewriteErr}
            </div>
          ) : null}

          {result ? (
            <div className="tai-result-wrap">
              <div className="tai-result-head">
                <strong>คำตอบจาก Team AI</strong>
                <small>{status?.model || ''}</small>
              </div>
              <div className="tai-result">
                <DiscordMarkdown text={result} />
              </div>
            </div>
          ) : null}

          {tool === 'duplicates' && rewritten ? (
            <div className="tai-result-wrap">
              <div className="tai-result-head">
                <strong>✨ เนื้อหาฉบับปรับปรุง</strong>
                <small>{status?.model || ''}</small>
              </div>
              <div className="tai-result">
                <DiscordMarkdown text={rewritten} />
              </div>
              <p className="tai-hint">Team AI ไม่ได้เผยแพร่หรือบันทึกข้อความนี้ลงบอร์ด — ตรวจสอบและคัดลอกไปโพสต์เองถ้าต้องการ</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
