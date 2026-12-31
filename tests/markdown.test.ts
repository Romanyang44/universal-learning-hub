import { test, expect } from 'vitest'
import { renderMd, inline, esc } from '../src/lib/markdown'

const malicious = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)>',
  '"><iframe src="javascript:alert(1)">',
  '<a href="javascript:alert(1)">x</a>',
  '<b onmouseover="alert(1)">x</b>',
]

function assertSafe(html: string) {
  const allowed = /<\/?(?:h[1-4]|p|ul|ol|li|blockquote|table|tr|th|td|pre|code|strong|em)>/g
  const stripped = html.replace(allowed, '')
  expect(stripped, html).not.toMatch(/[<>]/)
  expect(html).not.toMatch(/<[^>]*\s(?:on\w+|href|src)\s*=/i)
}

test('esc 转义 HTML 特殊字符', () => {
  expect(esc('<&>')).toBe('&lt;&amp;&gt;')
})

test('inline 先转义后替换，不产生可执行标签', () => {
  for (const payload of malicious) {
    const html = inline(`**${payload}** \`${payload}\` *${payload}*`)
    assertSafe(html)
    expect(html).not.toMatch(/<img/i)
  }
})

test('renderMd 各类块级结构中的恶意输入均被转义', () => {
  for (const payload of malicious) {
    const src = [
      `# ${payload}`,
      `## ${payload}`,
      '',
      `- ${payload}`,
      `1. ${payload}`,
      `> ${payload}`,
      '',
      '| 列 | 值 |',
      '| --- | --- |',
      `| ${payload.replace(/\|/g, '')} | x |`,
      '',
      '```',
      payload,
      '```',
      '',
      payload,
    ].join('\n')
    const html = renderMd(src)
    expect(html.length).toBeGreaterThan(0)
    assertSafe(html)
  }
})

test('renderMd 保留正常 Markdown 结构', () => {
  const html = renderMd('# 标题\n\n- **粗体** 和 `代码`\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n> 引用\n\n```\nx < y\n```')
  expect(html).toContain('<h1>标题</h1>')
  expect(html).toContain('<strong>粗体</strong>')
  expect(html).toContain('<code>代码</code>')
  expect(html).toContain('<table>')
  expect(html).toContain('<blockquote>引用</blockquote>')
  expect(html).toContain('<pre><code>x &lt; y\n</code></pre>')
})

test('renderMd 转义 & 防止实体注入', () => {
  expect(renderMd('&lt;script&gt;')).toContain('&amp;lt;script&amp;gt;')
})
