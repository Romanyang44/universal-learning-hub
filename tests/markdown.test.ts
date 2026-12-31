import test from 'node:test'
import assert from 'node:assert/strict'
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
  assert.ok(!/[<>]/.test(stripped), html)
  assert.ok(!/<[^>]*\s(?:on\w+|href|src)\s*=/i.test(html), html)
}

test('esc 转义 HTML 特殊字符', () => {
  assert.equal(esc('<&>'), '&lt;&amp;&gt;')
})

test('inline 先转义后替换，不产生可执行标签', () => {
  for (const payload of malicious) {
    const html = inline(`**${payload}** \`${payload}\` *${payload}*`)
    assertSafe(html)
    assert.ok(!/<img/i.test(html))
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
    assert.ok(html.length > 0)
    assertSafe(html)
  }
})

test('renderMd 保留正常 Markdown 结构', () => {
  const html = renderMd('# 标题\n\n- **粗体** 和 `代码`\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n> 引用\n\n```\nx < y\n```')
  assert.ok(html.includes('<h1>标题</h1>'))
  assert.ok(html.includes('<strong>粗体</strong>'))
  assert.ok(html.includes('<code>代码</code>'))
  assert.ok(html.includes('<table>'))
  assert.ok(html.includes('<blockquote>引用</blockquote>'))
  assert.ok(html.includes('<pre><code>x &lt; y\n</code></pre>'))
})

test('renderMd 转义 & 防止实体注入', () => {
  assert.ok(renderMd('&lt;script&gt;').includes('&amp;lt;script&amp;gt;'))
})
