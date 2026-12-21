import { useCallback, useEffect, useState } from 'react'

export type SkinId = 'library' | 'classic' | 'curious' | 'ronin' | 'ember'

export interface Skin {
  id: SkinId
  name: string
  tagline: string
  swatches: [string, string, string, string]
}

// Add a new skin here, then add its CSS block in skins.css.
export const SKINS: Skin[] = [
  {
    id: 'classic',
    name: 'Classic Bulletin',
    tagline: 'Soft pastel cards with a purple sidebar.',
    swatches: ['#faf5ec', '#2d2a4a', '#ff6b57', '#ffc94d'],
  },
  {
    id: 'library',
    name: 'Library Press',
    tagline: 'Cream paper, ink outlines, orange and yellow accents.',
    swatches: ['#f3ead8', '#e9631f', '#f6c72e', '#1c1611'],
  },
  {
    id: 'curious',
    name: 'Curious Editorial',
    tagline: 'Warm paper, tall ink display type, small orange accents.',
    swatches: ['#efe9da', '#1b1917', '#d97a45', '#e9c79f'],
  },
  {
    id: 'ronin',
    name: 'Ronin Red',
    tagline: 'Japanese Dark Editorial — ink black, blood red, washi ivory and muted gold.',
    swatches: ['#0f0d0b', '#b0231a', '#f3ebdb', '#c6a15b'],
  },
  {
    id: 'ember',
    name: 'HANGYON SNK',
    tagline: 'Light blue canvas, ink-black panels, brick-red accents.',
    swatches: ['#c8e0f4', '#031927', '#ba1200', '#9dd1f1'],
  },
]

// Classic Bulletin is the base CSS; users can pick another skin in the picker.
export const DEFAULT_SKIN: SkinId = 'classic'
const STORAGE_KEY = 'todo-skin'

export function readSkin(): SkinId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && SKINS.some((s) => s.id === saved)) return saved as SkinId
  } catch {
    /* private mode: fall back to the default skin */
  }
  return DEFAULT_SKIN
}

export function applySkin(id: SkinId) {
  const html = document.documentElement
  if (id === 'classic') html.removeAttribute('data-skin')
  else html.dataset.skin = id
  const meta = document.querySelector('meta[name="theme-color"]')
  const theme: Record<SkinId, string> = { classic: '#faf5ec', library: '#efe6d3', curious: '#efe9da', ronin: '#0f0d0b', ember: '#c8e0f4' }
  if (meta) meta.setAttribute('content', theme[id] || '#faf5ec')
}

export function useSkin() {
  const [skin, setSkinState] = useState<SkinId>(readSkin)

  useEffect(() => {
    applySkin(skin)
  }, [skin])

  const setSkin = useCallback((id: SkinId) => {
    try {
      localStorage.setItem(STORAGE_KEY, id)
    } catch {
      /* keep the skin for this session even if storage is blocked */
    }
    setSkinState(id)
  }, [])

  return [skin, setSkin] as const
}

export function SkinPicker({
  open,
  current,
  onPick,
  onClose,
}: {
  open: boolean
  current: SkinId
  onPick: (id: SkinId) => void
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="skin-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a skin"
      onClick={onClose}
    >
      <div className="skin-panel" onClick={(e) => e.stopPropagation()}>
        <div className="skin-panel-head">
          <div>
            <h2>CHOOSE A SKIN</h2>
            <p>Changes the look of the whole board. Saved on this device.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="skin-list">
          {SKINS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`skin-opt ${s.id === current ? 'on' : ''}`}
              aria-pressed={s.id === current}
              onClick={() => onPick(s.id)}
            >
              <span className="skin-preview" aria-hidden="true">
                <i style={{ background: s.swatches[0] }} />
                <i style={{ background: s.swatches[1] }} />
                <i style={{ background: s.swatches[2] }} />
                <i style={{ background: s.swatches[3] }} />
              </span>
              <span className="skin-opt-text">
                <strong>{s.name}</strong>
                <small>{s.tagline}</small>
              </span>
              <span className="skin-check">{s.id === current ? 'ACTIVE' : 'USE'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
