# Daily Tasks Log (Backend)

This file is the day-to-day “source of truth” for changes so the same work can be repeated on another branch without rewriting prompts.

## Thu, Jul 9, 2026

### Scheduled rejection/withdrawal emails (CST minute precision)

- **Summary**: Added scheduled send time support for rejection/withdrawn emails. Emails can be sent right away (no schedule) or scheduled for a specific America/Chicago time (stored without seconds) and dispatched by a scheduler endpoint.
- **Area**: api/db/email
- **URL**: `PATCH /candidates/{candidate_id}/application-status`
- **Payload**:

```json
{
  "application_status": "rejected_by_recruiter",
  "rejection_reason": "Not a fit",
  "rejection_note": "Thank you for your time.",
  "scheduled_email_time": "2026-07-09 14:30",
  "user_uuid": "00000000-0000-0000-0000-000000000000"
}
```

- **Notes**: When provided, `scheduled_email_time` is **stored as-is** (no timezone conversion server-side), with seconds dropped, into `candidates_info.scheduled_rejection_email_at`. FE should send this already converted to America/Chicago local time.
  **Update**: Email sending was removed from `PATCH /candidates/{candidate_id}/application-status` (FE can continue calling `/email/send`). Scheduled emails are sent only by `POST /start-scheduler`.

- **URL**: `POST /start-scheduler`
- **Payload**:

```json
{}
```

- **Notes**: Compares “now” in America/Chicago time (minute precision) against `scheduled_rejection_email_at` and sends due emails directly via internal email service (no bearer token). Clears `scheduled_rejection_email_at` after successful send.

### Candidate comments: attachments (pdf/docx/txt/png/jpeg)

- **Summary**: Added support for uploading and attaching documents/images to candidate comments while keeping the existing comments flow the same.
- **Area**: api/storage
- **URL**: `POST /candidates/{candidate_id}/comments/attachments`
- **Payload**: multipart form-data with `file`
- **Notes**: Uses `CANDIDATE_COMMENT_ATTACHMENTS_BUCKET` if set; otherwise reuses `GCS_EMAIL_ATTACHMENT_BUCKET` under the `candidate-comment-attachments/` prefix. Allowed: `.pdf .docx .txt .png .jpeg .jpg`.

- **URL**: `POST /candidates/{candidate_id}/comments`
- **Payload**:

```json
{
  "comment": "Please review the attached document.",
  "comment_type": "internal",
  "user_uuid": "00000000-0000-0000-0000-000000000000",
  "attachments": [
    { "gcs_url": "https://storage.googleapis.com/<bucket>/candidate-comment-attachments/<candidate_id>/<file>" }
  ]
}
```

### Activity API: external job batch ids for admin/recruiter

- **Summary**: `GET /activity` now also returns `external_job_batch_ids` from `job_sourcing_runs` when the requesting user is admin or recruiter.
- **Area**: api
- **URL**: `GET /activity?limit=50&offset=0&user_uuid=<uuid>`
- **Payload**: query params only
- **Notes**: Reads `job_sourcing_runs` where `initiated_by_user_uuid = user_uuid` and `external_job_batch_id is not null`, ordered newest first. Response adds `external_job_batch_ids: [123, 456, ...]`. Other roles get an empty list.

### First Interview recall schedule (DB + scheduler)

- **Summary**: Added a new table to schedule “recall” checks per job stage; `start-scheduler` now processes due schedules and sends the stored HTML email if candidates at/after the stage are fewer than `min_candidate`.
- **Area**: api/db/scheduler/email
- **URL**: `POST /scheduler/stage-recall`
- **Payload**:

```json
{
  "user_id": "00000000-0000-0000-0000-000000000000",
  "job_id": 1,
  "stage_name": "First Interview",
  "min_candidate": 3,
  "email_to_be_sent": "ops@acme.com",
  "email_to_be_sent_payload": {
    "subject": "Recall: First Interview needs candidates",
    "email_body": "<p>Recall: we still need candidates for First Interview.</p>"
  },
  "scheduled_at_time": "2026-07-09 14:30"
}
```

- **Notes**: `scheduled_at_time` is stored **as-is** (America/Chicago local time, no seconds). Backend maps `stage_name` to that job’s `job_stages.stage_id`. Scheduler evaluates “in stage or past stage” using `job_stages.sort_order` and current `candidates_info.candidate_status`.

### Scheduler: run tasks in parallel

- **Summary**: Updated `POST /start-scheduler` so scheduled rejection emails and stage recall schedules run concurrently (threads) on the same minute tick.
- **Area**: scheduler
- **URL**: `POST /start-scheduler`
- **Payload**:

```json
{}
```

### Task Template (copy/paste for each task)

- **Summary**: <what changed + why (1-2 lines)>
- **Area**: <api/db/background/infra/etc>
- **URL**: `<METHOD> </path>`
- **Payload**:

```json
{}
```

- **Notes**: <auth/headers/migrations/env vars/edge cases>

