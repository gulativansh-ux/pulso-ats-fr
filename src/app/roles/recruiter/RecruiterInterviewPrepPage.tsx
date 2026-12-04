import { Copy, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '../../ui/Button'
import { Card, CardContent, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Input'
import { Textarea } from '../../ui/Textarea'

export function RecruiterInterviewPrepPage() {
  const [prompt, setPrompt] = useState(
    `Task: You are an experienced recruitment consultant creating a candidate interview preparation sheet for a client interview.\n\nSpecifics:\n1. Create a clear and professional prep sheet that recruiters can send to candidates before their interview.\n2. Include a short overview of the client company (industry, mission, and key facts).\n3. Explain what the client is looking for in this position, including key skills, traits, and experience.\n4. Provide 5–10 example interview questions the candidate may be asked and tips to help them prepare.`,
  )
  const [client, setClient] = useState('Company Meta')
  const [role, setRole] = useState('Senior AI-Native Full Stack Engineer')
  const [generated, setGenerated] = useState<string | null>(null)

  const canGenerate = useMemo(() => client.trim() && role.trim(), [client, role])

  function generate() {
    const sheet = `Interview Preparation Sheet\n\nClient: ${client}\nRole: ${role}\n\nCompany overview\n- Industry: \n- Mission: \n- Key facts: \n\nWhat they’re looking for\n- Skills: \n- Traits: \n- Experience: \n\nInterview format\n- Duration: \n- Panel/1:1: \n- Topics: \n\nExample questions\n1) \n2) \n3) \n4) \n5) \n\nCandidate tips\n- \n- \n- \n`
    setGenerated(sheet)
  }

  async function copyToClipboard() {
    if (!generated) return
    try {
      await navigator.clipboard.writeText(generated)
    } catch {
      // ignore (permissions / insecure context)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <Card className="rounded-3xl xl:col-span-2">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-base font-semibold text-slate-900">Interview Preparation Sheet</div>
              <div className="text-sm text-slate-500">Generate, update, and share.</div>
            </div>
            <Button onClick={generate} disabled={!canGenerate}>
              <Sparkles className="h-4 w-4" />
              Generate new
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <div className="mb-1 text-xs font-medium text-slate-600">Client</div>
              <Input value={client} onChange={(e) => setClient(e.target.value)} />
            </label>
            <label>
              <div className="mb-1 text-xs font-medium text-slate-600">Role</div>
              <Input value={role} onChange={(e) => setRole(e.target.value)} />
            </label>
            <label className="sm:col-span-2">
              <div className="mb-1 text-xs font-medium text-slate-600">Prompt</div>
              <Textarea rows={8} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setGenerated((g) => (g ? `${g}\n\nUpdate:\n- ` : g))}>
              Add update
            </Button>
            <Button variant="secondary" onClick={copyToClipboard} disabled={!generated}>
              <Copy className="h-4 w-4" />
              Copy
            </Button>
            {/* temporarily disabled: Share
            <Button variant="secondary">
              <Share2 className="h-4 w-4" />
              Share all
            </Button>
            */}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader>
          <div className="text-base font-semibold text-slate-900">Output</div>
          <div className="text-sm text-slate-500">Generated prep sheet</div>
        </CardHeader>
        <CardContent>
          <pre className="max-h-[720px] overflow-auto whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-950 px-4 py-3 text-xs text-slate-100">
            {generated ?? 'Click “Generate new” to produce a prep sheet.'}
          </pre>
        </CardContent>
      </Card>
    </div>
  )
}

