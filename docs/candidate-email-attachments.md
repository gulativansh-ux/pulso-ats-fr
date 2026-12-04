# Candidate email attachments

## Summary

Added general file attachments to candidate emails in the **Messages** tab. Previously, only a prep sheet could be attached via **Send prepsheet**. Admins/recruiters can now attach their own files (PDF, DOCX, TXT, images) in addition to—or instead of—a prep sheet.

## User-facing behavior

### Where

- Candidate profile → **Messages** tab → **Email** channel
- Composer toolbar (bottom of the thread)

### Controls

| Control | Purpose |
|--------|---------|
| **Attach file** | Pick one or more local files to include in the email |
| **Send prepsheet** | Select a generated prep sheet (sent as DOCX) |

Both buttons sit together on the **right** side of the toolbar. Template tabs (Screening call, Interview invite, Follow up) stay on the **left**.

### Supported file types

- `pdf`, `docx`, `txt`, `png`, `jpeg`, `jpg`

Same set as comment attachments.

### Send rules

- Message body is **optional** if at least one attachment is present (prep sheet and/or files).
- Prep sheet and regular files can be sent **together** in one email.
- If the body is empty and only files are attached, a default body is used:  
  `"Please see the attached file(s)."`
- Prep-sheet-only sends still use the default prep sheet body when the message is empty.

### Requirements

- Candidate must have an **email address** to compose.
- **Attach file** requires the candidate to be **saved** (`candidate_id` exists), because uploads are scoped to the candidate.

## API flow

1. **Upload** each file: `POST /email/attachments` (multipart `file`, optional `candidate_id`)
2. **Send** email: `POST /email/send` with payload:

```json
{
  "email": "candidate@example.com",
  "subject": "Role title - UPDATED",
  "body": "Message text",
  "candidate_id": 123,
  "sent_by_user_id": "uuid",
  "attachments": [
    {
      "gcs_url": "https://...",
      "filename": "document.pdf",
      "content_type": "application/pdf"
    }
  ]
}
```

Prep sheet flow unchanged: build DOCX client-side → upload via `/email/attachments` → include in `attachments` array.

## Files changed

| File | Change |
|------|--------|
| `src/app/api/email.ts` | Added `EMAIL_ATTACHMENT_ALLOWED_EXT`, `validateEmailAttachment()` |
| `src/app/components/CandidateProfilePanel.tsx` | Email attachment state, upload/send logic, composer UI |
| `src/styles/candidate-details.css` | Styles for attachment chips and toolbar grouping |

## Implementation notes

### State

- `emailAttachments: File[]` — pending files before send
- `emailAttachmentInputRef` — hidden `<input type="file" multiple>`
- Existing `selectedPrepSheetForMessage` — prep sheet attachment (unchanged)

### Send handler (`handleSendEmail`)

1. Validates: email present; body **or** prep sheet **or** file attachments
2. Uploads prep sheet DOCX (if selected)
3. Uploads each file in `emailAttachments`
4. Calls `sendEmail` with combined `attachments` array
5. Clears message, prep sheet selection, and file attachments on success

### UI cleanup

- Switching to **LinkedIn** channel clears file attachments and prep sheet selection
- Invalid file type shows an inline error in the composer

## Test checklist

- [ ] Attach single PDF → send with message
- [ ] Attach multiple files → send
- [ ] Send with attachments only (no body)
- [ ] Attach file + prep sheet together
- [ ] Remove attachment chip before send
- [ ] Reject unsupported file type (e.g. `.zip`)
- [ ] Attach file disabled when candidate not saved
- [ ] Sent email shows attachments in message history
- [ ] Toolbar: **Attach file** and **Send prepsheet** grouped on the right

## Out of scope (current)

- Role restriction beyond existing Messages tab access
- Custom max file size on FE (relies on backend)
- Attachments on LinkedIn messages
- Offer letter flow (separate `/offers` path)
