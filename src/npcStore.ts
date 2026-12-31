// Tiny external store that tells the NPC which page is open.
// The NPC lives outside the routed page content, so it reads the page from here.

export interface NpcTool {
  tool: string
  label: string
  anim: string
}

export interface NpcState extends NpcTool {
  page: string
  tick: number
}

const TOOLS: Record<string, NpcTool> = {
  home: { tool: '🏠', label: 'Home', anim: 'bob' },
  homework: { tool: '✏️', label: 'Homework', anim: 'scribble' },
  announcements: { tool: '📢', label: 'Announcements', anim: 'shout' },
  community: { tool: '💬', label: 'Community', anim: 'chat' },
  chat: { tool: '💭', label: 'Chat', anim: 'think' },
  ai: { tool: '🤖', label: 'Team AI', anim: 'scan' },
  calendar: { tool: '📅', label: 'Calendar', anim: 'bob' },
  profile: { tool: '👤', label: 'Profile', anim: 'wave' },
  members: { tool: '👥', label: 'Members', anim: 'wave' },
  files: { tool: '📁', label: 'Files', anim: 'sort' },
  archive: { tool: '🗄️', label: 'Archive', anim: 'dust' },
  notifications: { tool: '🔔', label: 'Notifications', anim: 'ring' },
  settings: { tool: '⚙️', label: 'Settings', anim: 'spin' },
}

const DEFAULT_TOOL: NpcTool = { tool: '✨', label: 'Bulletin', anim: 'bob' }

let state: NpcState = { page: 'home', ...TOOLS.home, tick: 0 }
const listeners = new Set<() => void>()

export function setNpcPage(page: string) {
  if (state.page === page) return
  state = { page, ...(TOOLS[page] || DEFAULT_TOOL), tick: state.tick + 1 }
  listeners.forEach((l) => l())
}

export function getNpcState(): NpcState {
  return state
}

export function subscribeNpc(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
