import type { ModelSettings } from '../../packages/core'

export const PRESETS: (ModelSettings & { provider: string; baseUrl: string; model: string })[] = [
  { provider: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-flash' },
  { provider: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { provider: 'Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { provider: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  { provider: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { provider: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat' },
  { provider: 'Ollama 本机', baseUrl: 'http://localhost:11434/v1', model: 'qwen3.5:9b' },
  { provider: '自定义', baseUrl: '', model: '' },
]
