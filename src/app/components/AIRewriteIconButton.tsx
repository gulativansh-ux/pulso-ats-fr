import { Wand2 } from 'lucide-react'
import { useState } from 'react'
import { rewriteWithAI, type RewriteInput } from '../ai/rewrite'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'

export function AIRewriteIconButton({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [goal, setGoal] = useState<RewriteInput['goal']>('rewrite')
  const [tone, setTone] = useState<RewriteInput['tone']>('professional')
  const [working, setWorking] = useState(false)
  const [draft, setDraft] = useState(value)

  async function run() {
    setWorking(true)
    try {
      const out = await rewriteWithAI({ text: draft, goal, tone })
      setDraft(out)
    } finally {
      setWorking(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 rounded-lg border border-slate-200 bg-white p-0 hover:bg-slate-50"
        title={`Rewrite with AI: ${label}`}
        onClick={() => {
          setDraft(value)
          setOpen(true)
        }}
      >
        <Wand2 className="h-4 w-4 text-slate-700" />
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Rewrite with AI`}
        description={`Improve “${label}” in one click.`}
        footerClassName="app-modal__footer--split"
        footer={
          <>
            <div className="text-xs text-[var(--text-muted)]">
              AI rewrite runs in a modal and applies back to the field.
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setDraft(value)}>
                Reset
              </Button>
              <Button
                type="button"
                onClick={() => {
                  onChange(draft)
                  setOpen(false)
                }}
                disabled={!draft.trim()}
              >
                Apply
              </Button>
            </div>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="sm:col-span-1">
            <div className="mb-1 text-xs font-medium text-slate-600">Goal</div>
            <Select value={goal} onChange={(e) => setGoal(e.target.value as any)}>
              <option value="rewrite">Rewrite</option>
              <option value="shorten">Shorten</option>
              <option value="expand">Expand</option>
            </Select>
          </label>
          <label className="sm:col-span-1">
            <div className="mb-1 text-xs font-medium text-slate-600">Tone</div>
            <Select value={tone} onChange={(e) => setTone(e.target.value as any)}>
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="direct">Direct</option>
            </Select>
          </label>
          <div className="sm:col-span-1 flex items-end">
            <Button type="button" className="w-full" onClick={run} disabled={working || !draft.trim()}>
              {working ? 'Rewriting…' : 'Rewrite'}
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1 text-xs font-medium text-slate-600">Text</div>
          <textarea
            className="min-h-40 w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>

      </Modal>
    </>
  )
}

