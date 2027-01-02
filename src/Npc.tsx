import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getNpcState, subscribeNpc } from './npcStore'
import { requestAiTool, type AiToolId } from './aiToolBridge'

// Team AI tools shown around the NPC on long press.
const AI_TOOLS: { id: AiToolId; icon: string; label: string }[] = [
  { id: 'duplicates', icon: '🧐', label: 'ตรวจงาน' },
  { id: 'homework', icon: '📚', label: 'สรุปการบ้าน' },
  { id: 'chat', icon: '💬', label: 'AI Chat' },
  { id: 'organizer', icon: '🗂️', label: 'จัดลำดับ' },
  { id: 'announcement', icon: '📣', label: 'ร่างประกาศ' },
]
const HOLD_MS = 450
const MENU_RADIUS = 86
// Half of the 56px bubble and the gap kept from the screen edges.
const BUBBLE_R = 28
const EDGE = 8

// Sprite sheets: 5 columns x 5 rows = 25 frames each.
const FRAME_COUNT = 25
const COLS = 5
const ROWS = 5
// Size of the drawn sprite on screen (px).
const NPC_W = 64
const NPC_H = 56
// Height of the ground strip and the mobile bottom nav.
const GROUND_H = 34
const NAV_H = 54
const WALK_SPEED = 62 // px per second
const WALK_FPS = 12
const STAND_FPS = 5
// Real sprite sheets provided by the user (5x5 grids, 1280x1280). New model uploaded as (1).
const WALK_URL = '/npc/Namkhang-walk%20(1).png'
const IDLE_URL = '/npc/Namkhang-idle%20(1).png'
// Greeting sheet played once when the user enters the site.
// The sheet is 1536x1024 with 25 frames, but the frames are not on an equal
// grid and the character sits at a different spot in each frame. These tables
// hold the feet centre (x) and feet bottom (y) of every frame in the sheet, so
// each frame is placed on the same screen spot: the NPC stands still and just
// waves.
const GREET_URL = '/npc/PixelArtNPCGreetingSpriteSheet-ezgif.com-crop.png'
const GREET_FPS = 13
const GREET_TIME = FRAME_COUNT / GREET_FPS
const GREET_SCALE = 0.207
const GREET_BG = `${1536 * GREET_SCALE}px ${1024 * GREET_SCALE}px`
// Feet target inside the 64x56 sprite box (same foot line as the idle sheet).
const GREET_FOOT_X = 32
const GREET_FOOT_Y = 45.5
// Small clip window around the character. It hides the neighbour frames of the
// sheet, because the sheet is drawn at a scale where they would show up.
const GREET_WIN = { left: 12.5, top: 7.5, w: 46, h: 38 }
// Measured by matching the boots of each frame to the boots of frame 25, so
// the feet stay on one spot for the whole wave (no jitter).
const GREET_FX = [
  186, 490, 778, 1066, 1355, 201, 490, 778, 1066, 1355, 202, 490, 778, 1066, 1355, 202, 490, 778, 1066, 1355, 202, 490,
  778, 1066, 1355,
]
const GREET_FY = [
  199, 199, 199, 199, 199, 391, 391, 391, 391, 391, 583, 583, 583, 583, 583, 775, 775, 775, 775, 775, 967, 967, 967, 967, 967,
]
// Time the NPC stops and shows its tool after the page changes (ms).
const TOOL_TIME = 1700

// Greeting frame with per-frame alignment so the character does not jump.
function greetStyle(frame: number): React.CSSProperties {
  const i = (((frame % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT)
  const px = GREET_FOOT_X - GREET_WIN.left - GREET_FX[i] * GREET_SCALE
  const py = GREET_FOOT_Y - GREET_WIN.top - GREET_FY[i] * GREET_SCALE
  return {
    position: 'absolute',
    left: GREET_WIN.left,
    top: GREET_WIN.top,
    width: GREET_WIN.w,
    height: GREET_WIN.h,
    backgroundImage: `url("${GREET_URL}")`,
    backgroundSize: GREET_BG,
    backgroundPosition: `${px.toFixed(2)}px ${py.toFixed(2)}px`,
  }
}

// A frame of a 5x5 sheet as background-position.
function sheetStyle(url: string, frame: number, fallback?: string): React.CSSProperties {
  const col = frame % COLS
  const row = Math.floor(frame / COLS) % ROWS
  const pos = `${(col / (COLS - 1)) * 100}% ${(row / (ROWS - 1)) * 100}%`
  return {
    backgroundImage: fallback ? `url("${url}"), url("${fallback}")` : `url("${url}")`,
    backgroundSize: fallback ? `${COLS * 100}% ${ROWS * 100}%, contain` : `${COLS * 100}% ${ROWS * 100}%`,
    backgroundPosition: fallback ? `${pos}, center` : pos,
  }
}

function isMobile() {
  return window.matchMedia('(max-width: 960px)').matches
}

export function Npc() {
  const npc = useSyncExternalStore(subscribeNpc, getNpcState)
  // Lock the foot line to y = window.innerHeight - offset at all times.
  const offset = GROUND_H + (isMobile() ? NAV_H : 0)
  const [view, setView] = useState(() => ({
    w: window.innerWidth,
    y: window.innerHeight - offset,
  }))
  const [x, setX] = useState(24)
  const [facing, setFacing] = useState(1) // 1 = right, -1 = left
  const [frame, setFrame] = useState(0)
  const [moving, setMoving] = useState(true)
  const [showTool, setShowTool] = useState(false)
  const [pose, setPose] = useState(false)
  const [greeting, setGreeting] = useState(false)
  const [greetLine, setGreetLine] = useState('')
  const [greetLineOn, setGreetLineOn] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const xRef = useRef(24)
  const dirRef = useRef(1)
  const pauseRef = useRef(0)
  const animTimeRef = useRef(0)
  const toolTimerRef = useRef<number | undefined>(undefined)
  const poseTimerRef = useRef<number | undefined>(undefined)
  const tickRef = useRef(npc.tick)
  const greetRef = useRef(0)
  const greetedRef = useRef(false)
  const greetLineTimerRef = useRef<number | undefined>(undefined)
  const aiLineRef = useRef<Promise<void> | null>(null)
  const menuOpenRef = useRef(false)
  const holdTimerRef = useRef<number | undefined>(undefined)
  const holdAtRef = useRef<{ x: number; y: number } | null>(null)
  const actorRef = useRef<HTMLDivElement | null>(null)

  // Greet the user once per visit. Wait for the image to decode and for the
  // page to finish loading, so the first frames do not stutter.
  useEffect(() => {
    if (greetedRef.current) return
    let cancelled = false
    let timer = 0
    const start = () => {
      if (cancelled || greetedRef.current) return
      greetedRef.current = true
      greetRef.current = GREET_TIME
      pauseRef.current = 0
      animTimeRef.current = 0
      dirRef.current = 1
      setFacing(1)
      setMoving(false)
      setShowTool(false)
      setFrame(0)
      setGreeting(true)
    }
    const img = new Image()
    img.onload = () => {
      const go = () => {
        if (cancelled) return
        const begin = () => {
          // Wait for the AI greeting line (max 1.2s) so the bubble shows the
          // AI text right away, not the default "สวัสดี!".
          const wait = aiLineRef.current
            ? Promise.race([aiLineRef.current, new Promise<void>((r) => window.setTimeout(r, 1200))])
            : Promise.resolve()
          wait.then(() => {
            if (cancelled) return
            timer = window.setTimeout(start, 100)
          })
        }
        if (document.readyState === 'complete') begin()
        else window.addEventListener('load', begin, { once: true })
      }
      if (typeof img.decode === 'function') img.decode().then(go, go)
      else go()
    }
    img.onerror = () => {
      greetedRef.current = true
    }
    img.src = GREET_URL
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      img.onload = null
      img.onerror = null
    }
  }, [])

  // Ask the AI (same persona as Team AI) for a short greeting line on every
  // visit. If it fails or is slow, the NPC keeps the default "สวัสดี!".
  useEffect(() => {
    let cancelled = false
    const ctl = new AbortController()
    const timer = window.setTimeout(() => ctl.abort(), 12_000)
    const showLine = (text: string) => {
      if (cancelled) return
      const line = text.length > 48 ? `${text.slice(0, 47)}…` : text
      setGreetLine(line)
      setGreetLineOn(true)
      window.clearTimeout(greetLineTimerRef.current)
      greetLineTimerRef.current = window.setTimeout(() => setGreetLineOn(false), 3200)
    }
    aiLineRef.current = fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'greet' }),
      signal: ctl.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const raw = d && d.ok && typeof d.text === 'string' ? d.text : ''
        const line = raw
          .replace(/^["'“”\s]+|[\s"'“”]+$/g, '')
          .split('\n')
          .map((v: string) => v.replace(/^[-*•\s]+/, '').trim())
          .find(Boolean)
        showLine(line || 'สวัสดี!')
      })
      .catch(() => showLine('สวัสดี!'))
      .finally(() => window.clearTimeout(timer))
    return () => {
      cancelled = true
      ctl.abort()
      window.clearTimeout(timer)
    }
  }, [])

  // Keep the floor line locked when the window changes size.
  useEffect(() => {
    const onResize = () => {
      const off = GROUND_H + (isMobile() ? NAV_H : 0)
      setView({ w: window.innerWidth, y: window.innerHeight - off })
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  // When the page changes: stop, show the page tool and the idle pose for a moment.
  useEffect(() => {
    if (npc.tick === tickRef.current) return
    tickRef.current = npc.tick
    // Keep the greeting running; it cancels the page pause on purpose.
    if (greetRef.current > 0) return
    pauseRef.current = TOOL_TIME / 1000
    animTimeRef.current = 0
    setMoving(false)
    setShowTool(true)
    setPose(true)
    window.clearTimeout(toolTimerRef.current)
    window.clearTimeout(poseTimerRef.current)
    toolTimerRef.current = window.setTimeout(() => setShowTool(false), TOOL_TIME)
    poseTimerRef.current = window.setTimeout(() => setPose(false), TOOL_TIME)
  }, [npc.tick])

  useEffect(() => {
    return () => {
      window.clearTimeout(toolTimerRef.current)
      window.clearTimeout(poseTimerRef.current)
      window.clearTimeout(greetLineTimerRef.current)
      window.clearTimeout(holdTimerRef.current)
    }
  }, [])

  // Stop the mobile browser from starting text selection, the copy menu or
  // the context menu on the NPC. Touch events still drive the hold timer.
  useEffect(() => {
    const el = actorRef.current
    if (!el) return
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('touchstart', stop, { passive: false })
    el.addEventListener('contextmenu', stop)
    el.addEventListener('selectstart', stop)
    el.addEventListener('dragstart', stop)
    return () => {
      el.removeEventListener('touchstart', stop)
      el.removeEventListener('contextmenu', stop)
      el.removeEventListener('selectstart', stop)
      el.removeEventListener('dragstart', stop)
    }
  }, [])

  const cancelHold = () => {
    window.clearTimeout(holdTimerRef.current)
    holdAtRef.current = null
  }

  const openMenu = () => {
    cancelHold()
    if (menuOpenRef.current) return
    menuOpenRef.current = true
    setMenuOpen(true)
    setMoving(false)
    setShowTool(false)
  }

  const closeMenu = () => {
    if (!menuOpenRef.current) return
    menuOpenRef.current = false
    setMenuOpen(false)
    animTimeRef.current = 0
    if (greetRef.current <= 0) setMoving(true)
  }

  const pickAiTool = (id: AiToolId) => {
    requestAiTool(id)
    closeMenu()
    if (location.hash !== '#ai') location.hash = '#ai'
  }

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen])

  // Walk back and forth across the ground.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const maxX = () => Math.max(8, view.w - NPC_W - 8)

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      if (menuOpenRef.current) {
        // Stand still on the spot and play the idle pose while the menu is open.
        animTimeRef.current += dt
        const nextFrame = Math.floor(animTimeRef.current * STAND_FPS) % FRAME_COUNT
        setFrame((p) => (p === nextFrame ? p : nextFrame))
        raf = requestAnimationFrame(tick)
        return
      }

      if (greetRef.current > 0) {
        // Greeting wave: play every frame once, then walk again.
        greetRef.current -= dt
        animTimeRef.current += dt
        const nextFrame = Math.min(FRAME_COUNT - 1, Math.floor(animTimeRef.current * GREET_FPS))
        setFrame((p) => (p === nextFrame ? p : nextFrame))
        if (greetRef.current <= 0) {
          greetRef.current = 0
          animTimeRef.current = 0
          setGreeting(false)
          setMoving(true)
        }
      } else if (pauseRef.current > 0) {
        pauseRef.current -= dt
        animTimeRef.current += dt
        const nextFrame = Math.floor(animTimeRef.current * STAND_FPS) % FRAME_COUNT
        setFrame((p) => (p === nextFrame ? p : nextFrame))
        if (pauseRef.current <= 0) {
          // Paused between walks: sometimes turn around, but never at an edge.
          const limit = maxX()
          const inside = xRef.current > 12 && xRef.current < limit - 4
          if (inside && Math.random() < 0.45) dirRef.current = -dirRef.current
          // Flip the visual facing only now, so the NPC stops facing the wall
          // first, then turns and walks back smoothly.
          setFacing(dirRef.current)
          setMoving(true)
          animTimeRef.current = 0
        }
      } else {
        let nx = xRef.current + dirRef.current * WALK_SPEED * dt
        const limit = maxX()
        if (nx <= 8) {
          nx = 8
          dirRef.current = 1
          pauseRef.current = 0.7 + Math.random() * 2.2
          animTimeRef.current = 0
          // Stop walking at the edge: show the idle pose while paused instead
          // of freezing on a walk frame. Facing flips only when walking resumes.
          setMoving(false)
        } else if (nx >= limit) {
          nx = limit
          dirRef.current = -1
          pauseRef.current = 0.7 + Math.random() * 2.2
          animTimeRef.current = 0
          setMoving(false)
        } else if (Math.random() < dt * 0.12) {
          // Small chance to stop mid-way and look around.
          pauseRef.current = 1 + Math.random() * 2.5
          animTimeRef.current = 0
          setMoving(false)
        }
        xRef.current = nx
        setX(nx)
        // Only advance the walk animation while actually walking this tick.
        if (pauseRef.current <= 0) {
          animTimeRef.current += dt
          const nextFrame = Math.floor(animTimeRef.current * WALK_FPS) % FRAME_COUNT
          setFrame((p) => (p === nextFrame ? p : nextFrame))
        }
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [view.w])

  // Keep the NPC inside the new width after a resize.
  useEffect(() => {
    const limit = Math.max(8, view.w - NPC_W - 8)
    if (xRef.current > limit) {
      xRef.current = limit
      setX(limit)
    }
  }, [view.w])

  const sprite = greeting
    ? greetStyle(frame)
    : moving
      ? sheetStyle(WALK_URL, frame)
      : sheetStyle(IDLE_URL, frame)

  const top = view.y - NPC_H
  const spriteW = NPC_W
  const spriteH = NPC_H
  const cx = x + spriteW / 2
  const cy = top + spriteH / 2

  return (
    <>
    <div className="npc-layer" aria-hidden="true">
      <div className="npc-ground" />
      <div
        ref={actorRef}
        className={`npc-actor ${moving ? 'is-walking' : 'is-idle'} ${greeting ? 'is-greeting' : ''}`}
        style={{
          top,
          left: x,
          width: spriteW,
          height: spriteH,
          // Mirror the sprite when walking left.
          transform: `scaleX(${facing})`,
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.preventDefault()
          cancelHold()
          holdAtRef.current = { x: e.clientX, y: e.clientY }
          holdTimerRef.current = window.setTimeout(openMenu, HOLD_MS)
        }}
        onPointerMove={(e) => {
          const s = holdAtRef.current
          if (!s) return
          if (Math.abs(e.clientX - s.x) > 10 || Math.abs(e.clientY - s.y) > 10) cancelHold()
        }}
        onPointerUp={cancelHold}
        onPointerCancel={cancelHold}
        onPointerLeave={cancelHold}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
      >
        <div className={`npc-sprite npc-anim-${npc.anim}`} style={sprite} />
      </div>
      {/* Tool bubble is not mirrored, so it stays readable. */}
      <div
        className={`npc-tool npc-tool-${npc.anim} ${greeting || greetLineOn ? 'is-greet' : ''} ${
          showTool || greetLineOn || (greeting && Boolean(greetLine)) ? 'on' : ''
        }`}
        style={{
          top: top - 26,
          left: greeting || greetLineOn ? Math.min(Math.max(x + spriteW / 2, 88), Math.max(88, view.w - 88)) : x + spriteW / 2,
        }}
      >
        <span className="npc-tool-ico">{greeting || greetLineOn ? '👋' : npc.tool}</span>
        <span className="npc-tool-label">{greeting || greetLineOn ? greetLine : npc.label}</span>
      </div>
      <div className="npc-shadow" style={{ top: view.y - 8, left: x + NPC_W * 0.24 }} />
    </div>
    {menuOpen ? (
      <div
        className="npc-ai-menu"
        onClick={closeMenu}
        onContextMenu={(e) => e.preventDefault()}
      >
        {AI_TOOLS.map((t, i) => {
          const ang = ((160 - (i * 125) / (AI_TOOLS.length - 1)) * Math.PI) / 180
          // Keep every bubble fully on screen. Near a side edge it moves
          // inward; near the top or bottom it moves up or down.
          const minBx = EDGE + BUBBLE_R
          const maxBx = Math.max(minBx, view.w - EDGE - BUBBLE_R)
          const minBy = EDGE + BUBBLE_R
          const maxBy = Math.max(minBy, view.y - EDGE - BUBBLE_R)
          const bx = Math.min(Math.max(cx + MENU_RADIUS * Math.cos(ang), minBx), maxBx)
          const by = Math.min(Math.max(cy - MENU_RADIUS * Math.sin(ang), minBy), maxBy)
          return (
            <button
              key={t.id}
              type="button"
              className="npc-ai-bubble"
              style={{ left: bx, top: by, animationDelay: `${i * 35}ms` }}
              title={t.label}
              onClick={(e) => {
                e.stopPropagation()
                pickAiTool(t.id)
              }}
            >
              <span className="npc-ai-ico">{t.icon}</span>
              <span className="npc-ai-label">{t.label}</span>
            </button>
          )
        })}
      </div>
    ) : null}
    </>
  )
}
