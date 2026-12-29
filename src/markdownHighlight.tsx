import type { ReactNode } from 'react'

/** Small, dependency-free syntax highlighter for fenced code blocks. */

type Rule = [RegExp, string]

const HL: Record<string, Rule[]> = {
  js: [
    [/\/\/[^\n]*|\/\*[\s\S]*?\*\//, 'com'],
    [/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/, 'str'],
    [/\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?)\b/, 'num'],
    [
      /\b(?:const|let|var|function|return|if|else|for|while|new|class|import|export|from|default|async|await|try|catch|finally|throw|typeof|instanceof|true|false|null|undefined|this|switch|case|break|continue|interface|type|extends|in|of|do|yield|static|public|private|readonly|void|delete)\b/,
      'kw',
    ],
    [/[A-Za-z_$][\w$]*(?=\s*\()/, 'fn'],
  ],
  py: [
    [/#^[^\n]*/, 'com'],
    [/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/, 'str'],
    [/\b\d+(?:\.\d+)?\b/, 'num'],
    [
      /\b(?:def|class|return|if|elif|else|for|while|in|import|from|as|with|try|except|finally|raise|pass|True|False|None|and|or|not|lambda|yield|async|await|break|continue|is|global|nonlocal)\b/,
      'kw',
    ],
    [/[A-Za-z_]\w*(?=\s*\()/, 'fn'],
  ],
  html: [
    [/<!--[\s\S]*?-->/, 'com'],
    [/"(?:[^"\n])*"|'(?:[^'\n])*'/, 'str'],
    [/<\/?[A-Za-z][\w:-]*/, 'tag'],
    [/[\w:-]+(?==)/, 'attr'],
  ],
  css: [
    [/\/\*[\s\S]*?\*\//, 'com'],
    [/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/, 'str'],
    [/#^[\da-fA-F]{3,8}\b/, 'num'],
    [/\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?\b/, 'num'],
    [/[\w-]+(?=\s*:)/, 'prop'],
  ],
  json: [
    [/"(?:\\.|[^"\\\n])*"(?=\s*:)/, 'prop'],
    [/"(?:\\.|[^"\\\n])*"/, 'str'],
    [/-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/, 'num'],
    [/\b(?:true|false|null)\b/, 'kw'],
  ],
  sql: [
    [/--[^\n]*|\/\*[\s\S]*?\*\//, 'com'],
    [/'(?:''|[^'])*'/, 'str'],
    [/\b\d+(?:\.\d+)?\b/, 'num'],
    [
      /\b(?:select|from|where|insert|into|values|update|set|delete|create|table|alter|drop|join|left|right|inner|outer|on|and|or|not|null|is|as|order|by|group|having|limit|offset|distinct|union|all|case|when|then|else|end|primary|key|foreign|references|default|index|view|count|sum|avg|min|max)\b/,
      'kw',
    ],
  ],
  sh: [
    [/#^[^\n]*/, 'com'],
    [/"(?:\\.|[^"\\])*"|'[^']*'/, 'str'],
    [/\b(?:if|then|else|elif|fi|for|in|do|done|while|case|esac|function|echo|export|cd|mkdir|rm|cp|mv|npm|node|npx|git|sudo|chmod|curl|const|let)\b/, 'kw'],
  ],
}

const LANG_ALIAS: Record<string, string> = {
  js: 'js', javascript: 'js', jsx: 'js', ts: 'js', typescript: 'js', tsx: 'js', mjs: 'js', cjs: 'js', node: 'js',
  py: 'py', python: 'py', python3: 'py',
  html: 'html', xml: 'html', svg: 'html', vue: 'html',
  css: 'css', scss: 'css', sass: 'css', less: 'css',
  json: 'json', jsonc: 'json',
  sql: 'sql', mysql: 'sql', postgres: 'sql', postgresql: 'sql', sqlite: 'sql',
  sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh',
  diff: 'diff', patch: 'diff',
}

function diffNodes(code: string): ReactNode {
  const lines = code.split('\n')
  return (
    <>
      {lines.map((line, idx) => {
        let cls = ''
        if (/^(?:\+\+\+|---)/.test(line)) cls = 'diff-meta'
        else if (/^@@/.test(line)) cls = 'diff-hunk'
        else if (/^\+/.test(line)) cls = 'diff-add'
        else if (/^-/.test(line)) cls = 'diff-del'
        else if (/^(?:diff |index |new file|deleted file)/.test(line)) cls = 'diff-meta'
        return (
          <span key={idx} className={`md-diff-line${cls ? ` md-tok-${cls}` : ''}`}>
            {line || ' '}
          </span>
        )
      })}
    </>
  )
}

export function highlightCode(code: string, lang: string): ReactNode {
  const name = LANG_ALIAS[lang || ''] || ''
  if (name === 'diff') return diffNodes(code)
  const rules = name ? HL[name] : undefined
  if (!rules) return code
  const re = new RegExp(rules.map(([r]) => `(${r.source})`).join('|'), 'gi')
  const out: ReactNode[] = []
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(code))) {
    if (m[0] === '') {
      re.lastIndex++
      continue
    }
    if (m.index > last) out.push(code.slice(last, m.index))
    let cls = ''
    for (let g = 1; g < m.length; g++) {
      if (m[g] !== undefined) {
        cls = rules[g - 1][1]
        break
      }
    }
    out.push(
      <span key={m.index} className={`md-tok md-tok-${cls}`}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < code.length) out.push(code.slice(last))
  return <>{out}</>
}
