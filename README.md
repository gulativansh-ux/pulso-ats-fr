# Upstart13 ATS (Frontend)

## Run

- Install: `npm install`
- Dev: `npm run dev`
- Build: `npm run build`

## Environment

Create `.env` (see `.env.example`):

- `VITE_API_BASE_URL=http://localhost:8000`

## Backend endpoints used (current)

Admin:
- `POST /admin/companies` (create company user)
- `POST /admin/recruiters` (create recruiter user)
- `POST /admin/system-admins` (create system admin)

## Backend endpoints needed (next)

Auth:
- `POST /auth/sign-in` – **Request:** `{ "email": "string", "password": "string" }` – **Response:** `{ "auth_user_id": "string", "email": "string", "name": "string", "role": "admin"|"company"|"recruiter", "access_token": "string", "refresh_token": "string" }`
- `POST /auth/logout` (optional)
- `GET /auth/me` (optional)

Jobs:
- `GET /jobs?user_uuid=...&page=0` — Returns `{ total, total_entries, jobs }`. Page size 100. Filtered by user: admin=all jobs, company/recruiter=jobs for that company.

Dashboard (same UI for all roles, different scope):
- `GET /dashboard` (scoped: company/recruiter)
- `GET /admin/dashboard` (global: all companies/recruiters/jobs)

AI:
- `POST /ai/rewrite` → `{ "output": "..." }`
- `POST /ai/generate` — **Request:** `{ "type": "title"|"description", "prompt": "string?", "context": "string?" }` — **Response:** `{ "output": "string" }` (for Generate with AI on job title/description)

---

## Candidate & Resume AI Extraction

When the user drops a PDF resume and clicks **"Extract information with AI"**, the frontend calls:

### `POST /candidates/extract`

**Request:** `multipart/form-data`
- `resume` (file): PDF or DOC resume
- `job_id` (string): ID of the job posting to evaluate against (required – user must specify which job)

**Response:**
```json
{
  "name": "string",
  "email": "string",
  "phone": "string",
  "linkedIn": "string",
  "address": "string",
  "tags": ["string"],
  "seniority": "string",
  "salaryExpectation": "string",
  "englishLevel": "string",
  "summary": ["string"],
  "evaluation": {
    "rating": 4.4,
    "strengths": ["string"],
    "gaps": ["string"],
    "recommended": "string"
  },
  "reviewOutcome": {
    "rating": 4.5,
    "points": [{"type": "strength"|"consideration", "text": "string"}],
    "recommended": "string"
  }
}
```

The returned data is shown in the **Candidate Profile** panel (left: details + resume summary, right: Evaluation, Interview Questions, Messages, Comments, Review outcome, Offer).

---

## Prep Sheet (Interview Questions)

When a candidate moves to **First Interview**, a prep sheet is generated from the **job description** and can be sent via the Messages tab.

### `POST /jobs/:jobId/prep-sheet`

**Request:** (optional) `candidate_id` to tailor questions to the candidate
**Response:**
```json
{
  "questions": [
    {
      "question": "string",
      "rephrase": ["string"],
      "whyThisQuestion": "string"
    }
  ]
}
```

The prep sheet can be attached and sent via the **Send Prep Sheet** button in the Messages tab.

---

## Offer

When a candidate is given an offer, the recruiter fills the offer form (salary, start date, PTO, equipment, role responsibilities) and sends it via the messaging interface.

### `POST /candidates/:candidateId/offers`

**Request:**
```json
{
  "job_id": "string",
  "salary": "number",
  "salary_period": "month"|"year",
  "start_date": "string",
  "pto": "string",
  "equipment": "string",
  "role_responsibilities": "string"
}
```

The offer is sent to the candidate via email (Messages tab).

---

## Kanban Stage Change

### `PATCH /candidates/:id/stage`

**Request:** `{ "stage": "inbox"|"first"|"client_review"|"client_interview"|"reviewing"|"offered"|"hired" }`

Updates the candidate's stage when dragged to a new column.

