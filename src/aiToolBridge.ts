// Tiny bridge: the NPC long-press menu asks Team AI to open one tool.
// Team AI is rendered by the router, so the request is passed through here.

export type AiToolId = 'duplicates' | 'homework' | 'chat' | 'organizer' | 'announcement'

let pending: AiToolId | null = null
const listeners = new Set<(id: AiToolId) => void>()

export function requestAiTool(id: AiToolId) {
  pending = id
  listeners.forEach((l) => l(id))
}

export function subscribeAiTool(listener: (id: AiToolId) => void): () => void {
  listeners.add(listener)
  if (pending) {
    const p = pending
    pending = null
    listener(p)
  }
  return () => {
    listeners.delete(listener)
  }
}
