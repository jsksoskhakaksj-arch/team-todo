import type { ReactNode } from 'react'
import { TIME_FMT } from './markdownEmoji'

function relativeTime(diffMs: number) {
  const future = diffMs > 0
  const s = Math.floor(Math.abs(diffMs) / 1000)
  if (s < 45) return 'เมื่อสักครู่'
  let text: string
  if (s < 3600) text = `${Math.max(1, Math.round(s / 60))} นาที`
  else if (s < 86400) text = `${Math.round(s / 3600)} ชั่วโมง`
  else if (s < 2592000) text = `${Math.round(s / 86400)} วัน`
  else if (s < 31536000) text = `${Math.round(s / 2592000)} เดือน`
  else text = `${Math.round(s / 31536000)} ปี`
  return future ? `อีก ${text}` : `${text}ที่แล้ว`
}

export function Timestamp({ unix, fmt }: { unix: number; fmt: string }) {
  const d = new Date(unix * 1000)
  if (isNaN(d.getTime())) return <span className="md-time">{`<t:${unix}:${fmt}>`}</span>
  const code = 'tTdDfFR'.includes(fmt) ? fmt : 'f'
  const text =
    code === 'R'
      ? relativeTime(d.getTime() - Date.now())
      : new Intl.DateTimeFormat(undefined, TIME_FMT[code]).format(d)
  return (
    <time className="md-time" dateTime={d.toISOString()} title={d.toLocaleString()}>
      {text}
    </time>
  )
}
