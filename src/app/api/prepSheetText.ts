import type { PrepSheetContentBlock, PrepSheetResponse } from './prepSheets'
import { prepSheetDocumentTitle } from './prepSheets'

function bulletLines(items?: string[]): string[] {
  if (!items?.length) return []
  return items.filter((item) => item?.trim()).map((item) => `  • ${item.trim()}`)
}

function blockToLines(block: PrepSheetContentBlock): string[] {
  const lines: string[] = []
  if (block.heading?.trim()) lines.push(block.heading.trim())
  for (const paragraph of block.paragraphs ?? []) {
    if (paragraph?.trim()) lines.push(paragraph.trim())
  }
  lines.push(...bulletLines(block.bullets))
  if (block.avoid?.trim()) lines.push(`Avoid: ${block.avoid.trim()}`)
  if (block.prefer?.trim()) lines.push(`Prefer: ${block.prefer.trim()}`)
  return lines
}

function pushSection(lines: string[], title: string, bodyLines: string[]): void {
  const filtered = bodyLines.filter((line) => line.trim())
  if (!filtered.length) return
  if (lines.length > 0) lines.push('')
  lines.push(title.toUpperCase())
  lines.push('')
  lines.push(...filtered)
}

export function buildPrepSheetPlainText(sheet: PrepSheetResponse): string {
  const content = sheet.content
  if (!content) {
    return 'Interview prep sheet (see attached document).'
  }

  const title = prepSheetDocumentTitle(sheet)
  const created = new Date(sheet.created_at).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const lines: string[] = [title]

  if (content.position?.trim()) lines.push(content.position.trim())
  lines.push(`Interviewer type: ${sheet.interviewer_type}`)
  lines.push(`Generated: ${created}`)

  if (content.about_the_client?.trim()) {
    pushSection(lines, 'About the client', [content.about_the_client.trim()])
  }

  if (content.what_the_client_values?.length) {
    const body: string[] = []
    for (const block of content.what_the_client_values) {
      const blockLines = blockToLines(block)
      if (blockLines.length) {
        if (body.length) body.push('')
        body.push(...blockLines)
      }
    }
    pushSection(lines, 'What the client values', body)
  }

  if (content.what_the_client_expects) {
    const body: string[] = []
    if (content.what_the_client_expects.intro?.trim()) {
      body.push(content.what_the_client_expects.intro.trim())
    }
    body.push(...bulletLines(content.what_the_client_expects.bullets))
    pushSection(lines, 'What the client expects', body)
  }

  if (content.technical_topics_to_prepare?.length) {
    const body: string[] = []
    for (const topic of content.technical_topics_to_prepare) {
      const topicLines: string[] = []
      if (topic.category?.trim()) topicLines.push(topic.category.trim())
      topicLines.push(...bulletLines(topic.bullets))
      if (topicLines.length) {
        if (body.length) body.push('')
        body.push(...topicLines)
      }
    }
    pushSection(lines, 'Technical topics to prepare', body)
  }

  if (content.interview_process_and_structure?.length) {
    const body: string[] = []
    content.interview_process_and_structure.forEach((step, index) => {
      const stepLines: string[] = []
      if (step.step?.trim()) stepLines.push(`${index + 1}. ${step.step.trim()}`)
      stepLines.push(...bulletLines(step.items))
      if (stepLines.length) {
        if (body.length) body.push('')
        body.push(...stepLines)
      }
    })
    pushSection(lines, 'Interview process and structure', body)
  }

  if (content.behavioral_expectations) {
    const body: string[] = []
    if (content.behavioral_expectations.intro?.trim()) {
      body.push(content.behavioral_expectations.intro.trim())
    }
    body.push(...bulletLines(content.behavioral_expectations.bullets))
    pushSection(lines, 'Behavioral expectations', body)
  }

  if (content.practical_tips?.length) {
    const body: string[] = []
    for (const block of content.practical_tips) {
      const blockLines = blockToLines(block)
      if (blockLines.length) {
        if (body.length) body.push('')
        body.push(...blockLines)
      }
    }
    pushSection(lines, 'Practical tips', body)
  }

  return lines.join('\n')
}
