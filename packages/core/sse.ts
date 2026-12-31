export interface SseBlock {
  event?: string
  data: string
}

export function parseSseBlock(block: string): SseBlock | null {
  let event: string | undefined
  const data: string[] = []
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  if (!data.length) return null
  return { event, data: data.join('\n') }
}

export function openAiDelta(data: string): string | null {
  try {
    const parsed = JSON.parse(data)
    const content = parsed?.choices?.[0]?.delta?.content
    return typeof content === 'string' ? content : null
  } catch {
    return null
  }
}
