import { useState, type ReactNode } from 'react'

export function CustomEmoji({ name, id, animated }: { name: string; id: string; animated?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (broken) return <span className="md-emoji-fallback">:{name}:</span>
  const ext = animated ? 'gif' : 'png'
  return (
    <img
      className="md-emoji"
      src={`https://cdn.discordapp.com/emojis/${id}.${ext}?size=32`}
      alt={`:${name}:`}
      title={`:${name}:`}
      loading="lazy"
      onError={() => setBroken(true)}
    />
  )
}
