import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/** Show an image that fits the card. Click to open it large. GIFs keep moving. */
export function ZoomImage({
  src,
  alt = '',
  className = 'post-img',
}: {
  src: string
  alt?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        className="img-open"
        onClick={() => setOpen(true)}
        title="Click to view full size"
        aria-label="View image full size"
      >
        <img className={className} src={src} alt={alt} loading="lazy" />
        <span className="img-hint">🔍</span>
      </button>
      {open
        ? createPortal(
            <div
              className="lightbox"
              role="dialog"
              aria-modal="true"
              aria-label="Image preview"
              onClick={() => setOpen(false)}
            >
              <button
                type="button"
                className="lightbox-close"
                aria-label="Close image"
                onClick={(e) => {
                  e.stopPropagation()
                  setOpen(false)
                }}
              >
                ✕
              </button>
              <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
              <a
                className="lightbox-open"
                href={src}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                Open in new tab ↗
              </a>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
