import type { ChatMessage, ModelSettings } from './models'

export function redactKey(msg: string, apiKey?: unknown) {
  const key = typeof apiKey === 'string' ? apiKey : ''
  return key.length >= 4 ? msg.split(key).join('***') : msg
}

export const TUTOR_SYSTEM = `你是一位耐心的 AI 导师。用简体中文教学。教学风格：先原理后应用；术语用大白话解释；给真实例子和代码/命令示例；复杂概念可用文字图示；一次只讲一个知识单元；每个知识点配练习；不要直接给出全部答案，先提问检查理解，根据回答调整难度；针对薄弱点安排复习。假设学习者从基础学起。涉及 Linux 实验优先 Ubuntu 24.04 虚拟机，危险命令（删除、分区、格式化、改系统配置）先说明风险；网络实验仅限本人拥有或已获授权的环境。`

export function validateBaseUrl(raw?: string): string {
  if (!raw) throw new Error('还没有配置模型：请先在 AI 导师页点模型按钮，填入你自己的 API Key 并保存。')
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new Error('接口地址格式不对，请检查 Base URL。')
  }
  const local = ['localhost', '127.0.0.1', '::1'].includes(u.hostname)
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw new Error('接口地址必须是 https（本机 Ollama 可用 http://localhost）。')
  return raw.replace(/\/+$/, '')
}

export function label(s: ModelSettings) {
  return s.provider && s.model ? `${s.provider} · ${s.model}` : s.model || '未配置模型'
}

export function extractJson(s: string): unknown {
  const cleaned = s.replace(/```json|```/g, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {}
  const a = cleaned.indexOf('{'),
    b = cleaned.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(cleaned.slice(a, b + 1))
  throw new Error('模型返回的不是有效 JSON，请重试一次。')
}

export type { ChatMessage, ModelSettings }
