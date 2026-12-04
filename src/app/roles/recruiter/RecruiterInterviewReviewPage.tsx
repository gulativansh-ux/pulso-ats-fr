import { useState } from 'react'
import { Card, CardContent, CardHeader } from '../../ui/Card'
import { cn } from '../../ui/cn'

type Tab = 'transcript' | 'recording' | 'evaluation'

export function RecruiterInterviewReviewPage() {
  const [tab, setTab] = useState<Tab>('evaluation')

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <Card className="rounded-3xl xl:col-span-2">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-base font-semibold text-slate-900">After interview</div>
              <div className="text-sm text-slate-500">Transcript, recording, and review outcome.</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-xs font-medium text-slate-500">Rating</div>
              <div className="mt-1 text-lg font-semibold text-slate-900">4.5 / 5</div>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <TabButton active={tab === 'evaluation'} onClick={() => setTab('evaluation')}>
              Evaluation questions
            </TabButton>
            <TabButton active={tab === 'transcript'} onClick={() => setTab('transcript')}>
              Interview transcript
            </TabButton>
            <TabButton active={tab === 'recording'} onClick={() => setTab('recording')}>
              Interview recording
            </TabButton>
          </div>
        </CardHeader>
        <CardContent>
          {tab === 'evaluation' ? <EvaluationQuestions /> : null}
          {tab === 'transcript' ? <Transcript /> : null}
          {tab === 'recording' ? <Recording /> : null}
        </CardContent>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader>
          <div className="text-base font-semibold text-slate-900">Review outcome</div>
          <div className="text-sm text-slate-500">Five main points</div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <Point title="Clear hands-on experience building production LLM systems" tone="good" />
          <Point title="Strong architectural understanding of AI systems" tone="good" />
          <Point title="Good reasoning about scalability and concurrency" tone="good" />
          <Point title="Solid backend engineering foundation (9+ years)" tone="good" />
          <Point title="AI specialization is relatively recent (≈1–1.5 years)" tone="warn" />

          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
            <div className="text-xs font-semibold text-slate-700">Recommended</div>
            <div className="mt-1 text-sm text-slate-700">
              Advance to technical evaluation, with deeper validation of large-scale LLM platform
              experience.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-4 py-2 text-sm font-medium transition',
        active
          ? 'border-sky-200 bg-sky-50 text-slate-900'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  )
}

function EvaluationQuestions() {
  const items = [
    {
      q: 'In the LLM-based customer service solution you implemented, how did you structure the RAG architecture to ensure reliable responses?',
      r1: 'How did you design the ingestion, embeddings, and retrieval pipeline?',
      r2: 'What techniques did you use to reduce hallucinations?',
      why: 'Tests hands-on experience designing RAG systems in enterprise environments.',
    },
    {
      q: 'You developed multiple ML pipelines and ETL workflows. How did you design the architecture to support data processing and real-time AI services?',
      r1: 'How did you coordinate batch pipelines with real-time inference APIs?',
      r2: 'What infrastructure decisions helped maintain scalability and reliability?',
      why: 'Checks system design thinking across batch + realtime constraints.',
    },
    {
      q: 'You implemented agent-based AI solutions. How did you design the workflows and tool integrations to maintain consistent reasoning behavior?',
      r1: 'How do you control decision flows when multiple tools are available?',
      r2: 'What safeguards do you implement to avoid unstable agent behavior?',
      why: 'Probes agent orchestration patterns and guardrails.',
    },
  ]

  return (
    <div className="space-y-3">
      {items.map((it) => (
        <div key={it.q} className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
          <div className="text-sm font-semibold text-slate-900">{it.q}</div>
          <div className="mt-2 space-y-1 text-sm text-slate-700">
            <div>
              <span className="text-xs font-semibold text-slate-500">Rephrase 1:</span> {it.r1}
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Rephrase 2:</span> {it.r2}
            </div>
          </div>
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span className="font-semibold">Why this question:</span> {it.why}
          </div>
        </div>
      ))}
    </div>
  )
}

function Transcript() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-sm text-slate-700">
      Transcript content will appear here (grouped by stage: FIRST INTERVIEW, CLIENT INTERVIEW, OFFER).
    </div>
  )
}

function Recording() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-sm text-slate-700">
      Recording player placeholder.
    </div>
  )
}

function Point({ title, tone }: { title: string; tone: 'good' | 'warn' }) {
  return (
    <div
      className={cn(
        'rounded-2xl border px-4 py-3',
        tone === 'good' ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50',
      )}
    >
      <div className="text-sm font-medium text-slate-900">{title}</div>
    </div>
  )
}

