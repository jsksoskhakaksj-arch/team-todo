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
  ],
}
