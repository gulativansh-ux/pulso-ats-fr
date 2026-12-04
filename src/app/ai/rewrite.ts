import { apiJson } from '../api/client'

export type RewriteInput = {
  text: string
  goal?: 'rewrite' | 'shorten' | 'expand'
  tone?: 'professional' | 'friendly' | 'direct'
}

export async function rewriteWithAI(input: RewriteInput): Promise<string> {
  // If you later add a real endpoint, keep this signature and just implement it server-side.
  try {
    const res = await apiJson<{ output: string }>('/ai/rewrite', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    if (typeof res?.output === 'string' && res.output.trim()) return res.output.trim()
  } catch {
    // fall through to local rewrite
  }

  return localRewrite(input.text, input.goal)
}

function localRewrite(text: string, goal?: RewriteInput['goal']) {
  const t = text.trim().replace(/\s+/g, ' ')
  if (!t) return ''
  if (goal === 'shorten') return t.length > 160 ? `${t.slice(0, 157)}…` : t
  if (goal === 'expand') return `${t}\n\nKey responsibilities:\n- \n- \n\nMust-have skills:\n- \n- `
  return t
}

