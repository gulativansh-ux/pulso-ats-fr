import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { apiJson } from '../api/client'
import { HtmlWysiwygEditor } from '../components/HtmlWysiwygEditor'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'

type Props = {
  type: 'title' | 'description' | 'tags'
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** When generating description and description is empty, seed the prompt from this title. */
  titleContext?: string
  /** Called when `/content/regenerate` returns `openai_costing_id`. */
  onOpenaiCostingId?: (id: number) => void
}

export function AIGenerateButton({ type, value, onChange, placeholder, titleContext, onOpenaiCostingId }: Props) {
  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [working, setWorking] = useState(false)
  const [draft, setDraft] = useState('')
  const [promptError, setPromptError] = useState<string | null>(null)
  const draftHasHtml = type === 'description' && /<[^>]+>/.test(draft)
  const promptText = prompt.trim()
  const canGenerate = promptText.length > 0 && !working

  async function generate() {
    if (!promptText) {
      setPromptError('Enter a prompt before generating.')
      return
    }
    setPromptError(null)
    setWorking(true)
    try {
      const res = await apiJson<{
        content?: string
        output?: string
        openai_costing_id?: number | null
      }>(
        '/content/regenerate',
        {
          method: 'POST',
          body: JSON.stringify({
            prompt: promptText,
            type,
          }),
        },
      )
      if (
        typeof res?.openai_costing_id === 'number' &&
        Number.isFinite(res.openai_costing_id)
      ) {
        onOpenaiCostingId?.(res.openai_costing_id)
      }
      const text =
        typeof res?.content === 'string' && res.content.trim()
          ? res.content.trim()
          : typeof res?.output === 'string' && res.output.trim()
            ? res.output.trim()
            : ''
      if (text) {
        setDraft(text)
      } else {
        setDraft(fallbackGenerate(type, promptText))
      }
    } catch {
      setDraft(fallbackGenerate(type, promptText))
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
        className="ai-generate-btn"
        title={`Generate ${type === 'tags' ? 'tags' : type} with AI`}
        onClick={() => {
          let seededPrompt = ''
          if (type === 'title') {
            seededPrompt = value
          } else if (type === 'description') {
            seededPrompt = isHtmlContentEmpty(value)
              ? titleContext?.trim() ?? ''
              : stripHtml(value)
          }
          setPrompt(seededPrompt)
          setDraft('')
          setPromptError(null)
          setOpen(true)
        }}
      >
        <Sparkles className="ai-generate-btn__icon h-3.5 w-3.5" />
        <span className="text-xs font-medium">Generate with AI</span>
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Generate ${type === 'title' ? 'Job Title' : type === 'description' ? 'Job Description' : 'Job Tags'} with AI`}
        description="Describe the role and AI will generate content."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setDraft('')}>
              Reset
            </Button>
            <Button type="button" onClick={generate} disabled={!canGenerate}>
              {working ? 'Generating…' : 'Generate'}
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
          </>
        }
      >
        <div>
          <div className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Prompt *</div>
          <Textarea
            rows={3}
            placeholder={type === 'tags' ? 'e.g. senior engineer, remote, urgent, full-time...' : 'e.g. Senior full-stack engineer for fintech, 5+ years experience...'}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value)
              if (promptError && e.target.value.trim()) setPromptError(null)
            }}
          />
          {promptError ? (
            <div className="mt-1 text-xs font-medium text-rose-600">{promptError}</div>
          ) : null}
        </div>
        <div className="mt-4">
          <div className="mb-1 text-xs font-medium text-[var(--text-secondary)]">Generated</div>

          {draftHasHtml ? (
            <HtmlWysiwygEditor
              value={draft}
              onChange={setDraft}
              placeholder={placeholder}
              ariaLabel="Generated job description preview editor"
              className="bg-slate-50"
              editorClassName="min-h-72"
            />
          ) : (
            <div className="min-h-32 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
              {draft || `Click "Generate" to create ${type === 'tags' ? 'tags' : type}.`}
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}

function fallbackGenerate(type: 'title' | 'description' | 'tags', prompt: string): string {
  if (type === 'title') {
    return prompt.trim()
      ? `Senior ${prompt.split(/[,.]/)[0]?.trim() || 'Role'}`
      : 'Senior Software Engineer'
  }
  if (type === 'tags') {
    const base = prompt.trim() ? prompt.toLowerCase().split(/\s+/).slice(0, 3) : ['senior', 'remote']
    return [...base, 'urgent', 'full-time'].filter((v, i, a) => a.indexOf(v) === i).slice(0, 5).join(', ')
  }
  return prompt.trim()
    ? `About the role\n\n${prompt}\n\nResponsibilities\n- \n- \n\nRequirements\n- \n- `
    : `About the role\n\nWe are looking for a talented professional to join our team.\n\nResponsibilities\n- \n- \n\nRequirements\n- \n- `
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isHtmlContentEmpty(input: string): boolean {
  return stripHtml(input).length === 0
}
