import type { ClientRequestItem, CommentNotification, JobRequestPending } from './JobRequestsContext'
import { urgencyLabel } from './JobRequestsContext'
import {
  formatClientRequestDate,
  formatClientRequestDateTime,
  isOfferClientRequestType,
  parseOfferEquipmentDetails,
  parseProposedInterviewSlots,
  parseStringArrayField,
} from '../shared/clientRequestDisplay'
import { decodeHtmlEntities } from './parseJobRequestLocation'

export function clientRequestBellParts(r: ClientRequestItem): {
  line1: string
  line2: string
} {
  const company = r.company_name?.trim() || 'Unknown company'
  const rt = (r.request_type || '').toLowerCase().trim()
  const apiName =
    typeof r.raw.candidate_name === 'string' ? r.raw.candidate_name.trim() : ''
  const nameSuffix = apiName ? ` ${apiName}` : ''

  let line2: string
  if (isOfferClientRequestType(rt)) {
    const startDate =
      typeof r.raw.start_date === 'string' ? r.raw.start_date.trim() : ''
    const jobEquipment = parseStringArrayField(r.raw.job_equipment)
    const offerSpecs = parseStringArrayField(r.raw.offer_description)
    const legacySpecs = parseOfferEquipmentDetails(r.raw.offer_equipment_details)
    const specCount = offerSpecs.length || legacySpecs.length
    const offerBits: string[] = []
    if (startDate) offerBits.push(`start ${formatClientRequestDate(startDate)}`)
    if (r.raw.provide_equipment === true && jobEquipment.length > 0) {
      offerBits.push(
        `${jobEquipment.length} equipment item${jobEquipment.length === 1 ? '' : 's'}`,
      )
    }
    if (r.raw.provide_equipment === true && specCount > 0) {
      offerBits.push(`${specCount} spec${specCount === 1 ? '' : 's'}`)
    }
    line2 = `an offer for candidate${nameSuffix}${
      offerBits.length ? ` · ${offerBits.join(' · ')}` : ''
    }`
  } else if (rt === 'interview_request') {
    const proposed = parseProposedInterviewSlots(r.raw.proposed_interview_slots)
    const primary = formatClientRequestDateTime(r.scheduled_interview_at)
    const timeBits: string[] = []
    if (primary !== '—') timeBits.push(primary)
    if (proposed.length > 0) {
      timeBits.push(
        `${proposed.length} alt. time${proposed.length === 1 ? '' : 's'}`,
      )
    }
    line2 = `an interview request for candidate${nameSuffix}${
      timeBits.length ? ` · ${timeBits.join(' · ')}` : ''
    }`
  } else if (rt) {
    line2 = `a ${rt.replace(/_/g, ' ')}${apiName ? ` for ${apiName}` : ''}`
  } else {
    line2 = `a client request${apiName ? ` for ${apiName}` : ''}`
  }

  return {
    line1: `${company} is requesting`,
    line2,
  }
}

export function jobRequestToastCopy(r: JobRequestPending): {
  title: string
  description: string
} {
  return {
    title: r.position_title?.trim() || 'Untitled role',
    description: `${r.client?.trim() || '—'} · Urgency ${urgencyLabel(r.urgency)}`,
  }
}

export function clientRequestToastCopy(r: ClientRequestItem): {
  title: string
  description: string
} {
  const { line1, line2 } = clientRequestBellParts(r)
  return { title: line1, description: line2 }
}

export function commentNotificationBellParts(n: CommentNotification): {
  line1: string
  line2: string
} {
  const message = n.message?.trim()
  const actor = n.actor_name?.trim()
  const candidate = n.candidate_name?.trim()
  const line1 =
    message ||
    (actor && candidate
      ? `${actor} commented on ${candidate}`
      : actor
        ? `${actor} added a comment`
        : 'New comment')
  const excerpt = n.comment_excerpt ? decodeHtmlEntities(n.comment_excerpt) : ''
  return {
    line1,
    line2: excerpt ? `“${excerpt}”` : '',
  }
}

export function formatNotificationTime(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  const diffMs = Date.now() - d.getTime()
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return d.toLocaleDateString()
}

export function pendingNotificationsToastCopy({
  jobCount,
  clientCount,
  commentCount = 0,
}: {
  jobCount: number
  clientCount: number
  commentCount?: number
}): { title: string; description: string } {
  const total = jobCount + clientCount + commentCount
  const title =
    total === 1
      ? 'You have 1 pending notification'
      : `You have ${total} pending notifications`

  const parts: string[] = []
  if (commentCount > 0) {
    parts.push(`${commentCount} comment${commentCount === 1 ? '' : 's'}`)
  }
  if (jobCount > 0) {
    parts.push(`${jobCount} job request${jobCount === 1 ? '' : 's'}`)
  }
  if (clientCount > 0) {
    parts.push(`${clientCount} client request${clientCount === 1 ? '' : 's'}`)
  }

  return { title, description: parts.join(' · ') }
}
