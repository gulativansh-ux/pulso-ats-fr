import { apiJson } from './client'

export type LinkedInAgentTrace = {
  id: number
  job_batch_id: number
  traces: string
}

function asTraceArray(input: unknown): LinkedInAgentTrace[] {
  const raw = Array.isArray(input)
    ? input
    : input && typeof input === 'object' && Array.isArray((input as { items?: unknown }).items)
      ? (input as { items: unknown[] }).items
      : input && typeof input === 'object' && Array.isArray((input as { data?: unknown }).data)
        ? (input as { data: unknown[] }).data
        : []

  return raw
    .map((item): LinkedInAgentTrace | null => {
      if (!item || typeof item !== 'object') return null
      const o = item as Record<string, unknown>
      const id = Number(o.id)
      const jobBatchId = Number(o.job_batch_id)
      const traces = typeof o.traces === 'string' ? o.traces : ''
      if (!Number.isFinite(id) || !Number.isFinite(jobBatchId)) return null
      return { id, job_batch_id: jobBatchId, traces }
    })
    .filter((x): x is LinkedInAgentTrace => x !== null)
}

export async function fetchLinkedInAgentTraces(
  jobBatchId: number,
): Promise<LinkedInAgentTrace[]> {
  const params = new URLSearchParams({
    job_batch_id: String(jobBatchId),
    select: 'job_batch_id,traces,id',
    order: 'id.asc',
  })
  const raw = await apiJson<unknown>(
    `/sourcing/linkedin-agent-traces?${params.toString()}`,
  )
  return asTraceArray(raw)
}
