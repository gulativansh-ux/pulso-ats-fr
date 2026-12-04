# Candidate share + public page (FE integration)

Backend APIs for:

1. Per-email magic-link share (`candidate_share`)
2. Open public URL (`candidate_open_share`)
3. Public candidate page (`GET /public/candidate`)
4. Job `show_video` behavior on the public page

---

## Auth

| Surface | Auth |
|---------|------|
| `/candidates/{id}/share*` | `Authorization: Bearer <JWT>` — role **admin** or **recruiter** only |
| `GET /candidates/{id}` share fields | Same: admin/recruiter get `public_share_*`; company / company_member do **not** |
| `GET /public/candidate` | **No auth** |

Company / company_member: do **not** show share management UI.

---

## Public URL shape

From backend env (no trailing slash on `FRONTEND_BASE_URL`):

```
{FRONTEND_BASE_URL}{CANDIDATE_SHARE_PATH}/{raw_token}
```

Defaults:

- `CANDIDATE_SHARE_PATH=/share/candidate`

Example:

```
https://app.example.com/share/candidate/<token>
```

**FE route (required):** `/share/candidate/[token]`

On load:

```
GET /public/candidate?shareToken={token}
```

Use the **raw** path segment. Do **not** hash on FE.

---

## 1. Public candidate page (no auth)

### `GET /public/candidate?shareToken=<raw_token>`

**Query**

| Param | Required | Notes |
|--------|----------|--------|
| `shareToken` | yes | Token from the FE URL. Do not hash. |

**Success `200`**

Same general field set as admin candidate detail, with these rules:

- IDs stripped: `id`, `*_id`, `user_uuid`, `bucket_name`
- `null` values kept (shape-stable)
- Only **public** `candidates_comments` (`comment_type === "public"`)
- Removed: `interview_questions`, internal `comments`, `client_rating_notes`
- Removed: `public_share_url`, `public_share_active`
- `videos` is `[]` if the job’s `show_video` is `false`

**Example (illustrative; extra fields may appear):**

```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "phone": "+1...",
  "linkedin": "https://www.linkedin.com/in/jane-doe",
  "job_title": "Senior Backend Engineer",
  "rating": "4.5",
  "summary": "...",
  "evaluation": "...",
  "resume_url": "https://...",
  "candidates_comments": [
    {
      "comment": "Strong communicator",
      "comment_type": "public"
    }
  ],
  "videos": [
    {
      "filename": "intro.mp4",
      "view_url": "https://...",
      "created_at": "2026-08-24T12:00:00"
    }
  ]
}
```

**Error `404`**

```json
{
  "detail": "Share link is invalid or no longer available"
}
```

UI copy: **Share link is invalid or no longer available**

---

## 2. Email magic-link share (authenticated)

### `POST /candidates/{candidate_id}/share`

Create / reuse / reactivate per-email shares. **Does not return tokens or URLs.**

**Body**

```json
{
  "emails": ["a@client.com", "b@client.com"],
  "subject": "Candidate profile",
  "body": "Please review this candidate. {{share_url}}",
  "is_html": false
}
```

| Field | Required | Default | Notes |
|--------|----------|---------|--------|
| `emails` | yes | — | Non-empty. Deduped and lowercased. |
| `subject` | no | `null` | Stored and used on send. |
| `body` | no | `null` | Use `{{share_url}}` or backend appends the link. |
| `is_html` | no | `false` | HTML vs plain text. |

**Response `200`**

```json
{
  "candidate_id": 123,
  "items": [
    { "email": "a@client.com", "status": "created" },
    { "email": "b@client.com", "status": "existing" }
  ]
}
```

`status`: `created` | `existing` | `reactivated`

---

### `GET /candidates/{candidate_id}/shares`

No body.

**Response `200`**

```json
[
  { "email": "a@client.com", "share_status": "active" },
  { "email": "b@client.com", "share_status": "inactive" }
]
```

---

### `DELETE /candidates/{candidate_id}/share`

Soft-revoke (does not delete the row).

**Body**

```json
{
  "emails": ["a@client.com"]
}
```

**Response `200`**

```json
{
  "candidate_id": 123,
  "items": [
    { "email": "a@client.com", "status": "revoked", "detail": null }
  ]
}
```

If there was no row for that email:

```json
{
  "email": "missing@client.com",
  "status": "revoked",
  "detail": "Share not found"
}
```

---

### `POST /candidates/{candidate_id}/share/send`

Sends magic-link emails. Uses stored subject/body. **One send per share.**

**Body**

```json
{
  "emails": ["a@client.com", "b@client.com"]
}
```

**Response `200`** (HTTP 200 even when some items fail)

```json
{
  "candidate_id": 123,
  "items": [
    { "email": "a@client.com", "sent": true, "detail": null },
    { "email": "b@client.com", "sent": false, "detail": "Email already sent" }
  ]
}
```

Per-row `detail` when `sent` is `false`:

| `detail` | Meaning |
|----------|---------|
| `Share not found` | No share row for that email |
| `Share is inactive` | Revoked / inactive |
| `Email already sent` | Already sent once |

Email body: if `{{share_url}}` is present it is replaced; otherwise the link is appended.

---

## 3. Open public URL (authenticated)

**Warn before enable / rotate.**  
`POST .../share/public` **always** mints a new token. The previous public URL becomes invalid.

### `POST /candidates/{candidate_id}/share/public`

No body.

**Response `200`**

```json
{
  "candidate_id": 123,
  "public_share_url": "https://app.example.com/share/candidate/<raw_token>",
  "public_share_active": true
}
```

Show the URL and offer copy.

---

### `DELETE /candidates/{candidate_id}/share/public`

No body.

**Response `200`**

```json
{
  "candidate_id": 123,
  "public_share_url": null,
  "public_share_active": false
}
```

---

## 4. Candidate detail (authenticated)

### `GET /candidates/{candidate_id}`

Send Bearer JWT (and/or existing `user_uuid` if the FE already uses that for role filtering).

**Admin / recruiter extra fields (always present for those roles):**

Never enabled:

```json
{
  "public_share_url": null,
  "public_share_active": false
}
```

After enable:

```json
{
  "public_share_url": "https://app.example.com/share/candidate/<token>",
  "public_share_active": true
}
```

**Company / company_member:** `public_share_url` and `public_share_active` are **omitted**.

Prefer reading `public_share_*` from this GET. Refresh after enable/disable.

---

## 5. `show_video` (job flag)

**There is no job create/update API for `show_video` yet.**

| Item | Detail |
|------|--------|
| Column | `jobs_description.show_video` |
| Type | `boolean not null` |
| Default | `true` (existing jobs keep videos) |
| Used by | `GET /public/candidate` only |
| If `false` | Public response has `"videos": []` |
| Authenticated `GET /candidates/{id}` | Still returns videos (not filtered yet) |

**FE for now:** do not build a job “show video” toggle until a job API exists. Public page may still receive videos while the default is `true`.

---

## Errors (share management)

| Status | When |
|--------|------|
| `401` | Missing / invalid JWT |
| `403` | Not admin or recruiter |
| `404` | Candidate missing, or public token invalid/inactive |
| `422` | Empty emails / invalid email format |
| `500` | e.g. `FRONTEND_BASE_URL` not configured when building a URL |

---

## Suggested FE UX

1. After sign-in, if role is `admin` or `recruiter`, show Share on the candidate.
2. **Email share:** emails + subject/body → `POST .../share` → optional `POST .../share/send` → list `GET .../shares` → revoke `DELETE .../share`.
3. **Public link:** on → `POST .../share/public` (copy URL). Off → `DELETE .../share/public`. Warn before turning on again (old URL dies).
4. Public route `/share/candidate/{token}` → `GET /public/candidate?shareToken={token}` → no login. On `404`, show the error copy above.

---

## Constraints

- Never invent or hash tokens on FE.
- Per-email create/send APIs **do not** return magic URLs. Only `public_share_url` from public enable or candidate detail.
- Do not mix this work with SSE / desktop notifications.
