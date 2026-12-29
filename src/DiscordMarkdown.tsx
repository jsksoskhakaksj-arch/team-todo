import { parseBlocks } from './markdownBlocks'

export function DiscordMarkdown({ text }: { text: string }) {
  const source = String(text || '').replace(/\r\n?/g, '\n')
  return <div className="md">{parseBlocks(source)}</div>
}
