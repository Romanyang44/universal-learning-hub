import { useMemo } from 'react'
import { renderMd } from '../lib/markdown'

export function Md({ text }: { text: string }) {
  const html = useMemo(() => renderMd(text || ''), [text])
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
}
