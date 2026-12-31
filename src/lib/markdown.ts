export function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
export function inline(s: string) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
}
export function renderMd(src: string) {
  const lines = src.split('\n')
  let out = '',
    inCode = false,
    code = '',
    list: string | null = null,
    table: string[][] = []
  const flushTable = () => {
    if (!table.length) return
    const [h, ...rows] = table
    out += '<table><tr>' + h.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr>' + rows.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</table>'
    table = []
  }
  const closeList = () => {
    if (list) {
      out += `</${list}>`
      list = null
    }
  }
  for (const line of lines) {
    if (line.startsWith('```')) {
      if (inCode) {
        out += `<pre><code>${esc(code)}</code></pre>`
        code = ''
        inCode = false
      } else {
        flushTable()
        closeList()
        inCode = true
      }
      continue
    }
    if (inCode) {
      code += line + '\n'
      continue
    }
    if (/^\|.*\|$/.test(line.trim())) {
      if (/^\|[\s:|-]+\|$/.test(line.trim())) continue
      table.push(
        line
          .trim()
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim())
      )
      continue
    } else flushTable()
    const h = line.match(/^(#{1,4})\s+(.*)/)
    if (h) {
      closeList()
      out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`
      continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      if (list !== 'ul') {
        closeList()
        out += '<ul>'
        list = 'ul'
      }
      out += `<li>${inline(line.replace(/^\s*[-*]\s+/, ''))}</li>`
      continue
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      if (list !== 'ol') {
        closeList()
        out += '<ol>'
        list = 'ol'
      }
      out += `<li>${inline(line.replace(/^\s*\d+\.\s+/, ''))}</li>`
      continue
    }
    closeList()
    if (/^>\s?/.test(line)) {
      out += `<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`
      continue
    }
    if (line.trim()) out += `<p>${inline(line)}</p>`
  }
  if (inCode) out += `<pre><code>${esc(code)}</code></pre>`
  flushTable()
  closeList()
  return out
}
