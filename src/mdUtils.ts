export const MAX_DEPTH = 6
export const ESCAPABLE = '\\`*_~|>#-[]()<:.!@'

export const trimEndUrl = (url: string) => {
  let out = url
  while (/[.,;:!?)\]]$/.test(out)) out = out.slice(0, -1)
  return out
}

export function linkLabel(url: string) {
  if (url.length <= 42) return url
  const host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0]
  return `${host}/…${url.slice(-10)}`
}

export function isUrlStart(text: string, i: number) {
  const rest = text.slice(i, i + 8).toLowerCase()
  if (!(rest.startsWith('http://') || rest.startsWith('https://') || rest.startsWith('www.'))) return false
  return i === 0 || !/[\w/]/.test(text[i - 1])
}
