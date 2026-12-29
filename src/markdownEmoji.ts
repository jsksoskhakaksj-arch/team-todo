/** Emoji shortcodes (:name:) and timestamp formats for Discord-style markdown. */

export const EMOJI_MAP: Record<string, string> = {
  smile: '😄', smiley: '😃', grinning: '😁', grin: '😁', joy: '😂', rofl: '🤣', laughing: '😆',
  wink: '😉', blush: '😊', slight_smile: '🙂', upside_down: '🙃', heart_eyes: '😍', kissing_heart: '😘',
  thinking: '🤔', neutral_face: '😐', expressionless: '😑', roll_eyes: '🙄', smirk: '😏', sweat_smile: '😅',
  sob: '😭', cry: '😢', rage: '😡', angry: '😠', sunglasses: '😎', explode: '🤯', scream: '😱', sleeping: '😴',
  skull: '💀', ghost: '👻', alien: '👽', robot: '🤖', poop: '💩', clown: '🤡', eyes: '👀', brain: '🧠',
  heart: '❤️', broken_heart: '💔', sparkling_heart: '💖', two_hearts: '💕', heartpulse: '💗', blue_heart: '💙',
  green_heart: '💚', yellow_heart: '💛', purple_heart: '💜', black_heart: '🖤', white_heart: '🤍',
  fire: '🔥', sparkles: '✨', star: '⭐', star2: '🌟', zap: '⚡', boom: '💥', tada: '🎉', confetti_ball: '🎊',
  warning: '⚠️', white_check_mark: '✅', heavy_check_mark: '✔️', x: '❌', question: '❓', exclamation: '❗',
  thumbsup: '👍', '+1': '👍', thumbsdown: '👎', '-1': '👎', ok_hand: '👌', clap: '👏', wave: '👋', pray: '🙏',
  muscle: '💪', point_right: '👉', point_left: '👈', point_up: '☝️', point_down: '👇', raised_hands: '🙌',
  '100': '💯', partying_face: '🥳', rocket: '🚀', sweat_drops: '💦', dizzy: '💫', speech_balloon: '💬',
  calendar: '📅', memo: '📝', books: '📚', book: '📖', pencil: '📝', pushpin: '📌', bell: '🔔', headphones: '🎧',
  computer: '💻', phone: '📱', link: '🔗', lock: '🔒', key: '🔑', hammer: '🔨', wrench: '🔧', gear: '⚙️',
  coffee: '☕', pizza: '🍕', hamburger: '🍔', cookie: '🍪', birthday: '🎂', trophy: '🏆', medal: '🏅',
  soccer: '⚽', basketball: '🏀', game_die: '🎲', music: '🎵', hourglass: '⌛', clock: '🕐', sunny: '☀️',
  cloud: '☁️', rainbow: '🌈', snowflake: '❄️', umbrella: '☔', crescent_moon: '🌙', earth_asia: '🌏',
}

export const TIME_FMT: Record<string, Intl.DateTimeFormatOptions> = {
  t: { hour: '2-digit', minute: '2-digit' },
  T: { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  d: { year: 'numeric', month: '2-digit', day: '2-digit' },
  D: { year: 'numeric', month: 'long', day: 'numeric' },
  f: { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' },
  F: { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit' },
}
