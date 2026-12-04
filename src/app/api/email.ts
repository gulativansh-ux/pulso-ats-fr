import { apiFormData, apiJson } from './client'

export const EMAIL_ATTACHMENT_ALLOWED_EXT = new Set([
  'pdf',
  'docx',
  'txt',
  'png',
  'jpeg',
  'jpg',
])

export function validateEmailAttachment(file: File): string | null {
  const name = (file?.name ?? '').trim()
  const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() : ''
  if (!ext || !EMAIL_ATTACHMENT_ALLOWED_EXT.has(ext)) {
    return 'Unsupported attachment type. Allowed: pdf, docx, txt, png, jpeg, jpg.'
  }
  return null
}

export type EmailAttachmentUploadResponse = {
  gcs_url: string
  object_path?: string
  filename: string
  content_type: string
}

export type EmailAttachmentRef = {
  gcs_url: string
  filename: string
  content_type: string
}

export type SendEmailPayload = {
  email: string
  subject: string
  body: string
  candidate_id?: number | null
  sent_by_user_id?: string | null
  attachments?: EmailAttachmentRef[]
}

export async function uploadEmailAttachment(
  file: File,
  candidateId?: number | null,
): Promise<EmailAttachmentUploadResponse> {
  const formData = new FormData()
  formData.append('file', file)
  if (candidateId != null) {
    formData.append('candidate_id', String(candidateId))
  }
  return apiFormData<EmailAttachmentUploadResponse>('/email/attachments', formData)
}

export async function sendEmail(payload: SendEmailPayload): Promise<unknown> {
  return apiJson<unknown>('/email/send', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
