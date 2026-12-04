import { apiJson } from "./client";

/** The latest "Find matches" run on a job (GET /jobs/{id}/pool-matches/run). */
export type PoolMatchRun = {
  job_id: number;
  run_id: number | null;
  status: "running" | "done" | "failed" | null;
  profiles_embedded: number;
  profiles_shortlisted: number;
  profiles_evaluated: number;
  evaluations_failed: number;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
  /** The job's title or description changed after this run started. */
  stale: boolean;
};

/** One job the suggested person is, or was, on. */
export type PoolMatchJob = {
  candidate_id: number;
  job_id: number;
  job_title: string | null;
  /** Admins only; null for recruiters. */
  client: string | null;
  candidate_status: string;
  application_status: string;
  rejection_reason: string | null;
  added_at: string | null;
};

export type PoolMatch = {
  match_id: number;
  source_candidate_id: number | null;
  /** The row this viewer may open; null when their permissions allow none. */
  profile_candidate_id: number | null;
  name: string | null;
  profile_image_url: string | null;
  location_country: string | null;
  seniority: string | null;
  similarity: number | null;
  rating: number | null;
  summary: string | null;
  evaluation: string | null;
  eval_error: string | null;
  stale: boolean;
  rejected_elsewhere: boolean;
  added_candidate_id: number | null;
  jobs: PoolMatchJob[];
};

export type PoolMatchList = {
  job_id: number;
  /** The latest run, for its progress; the matches are from the last one that finished. */
  run: PoolMatchRun;
  /** The intake rating gate; Add to job is offered only from this rating up. */
  min_rating: number;
  matches: PoolMatch[];
};

export type PoolMatchAddResult = {
  match_id: number;
  job_id: number;
  candidate_id: number;
  application_status: string;
  message: string;
};

export function startPoolMatchRun(jobId: string | number): Promise<PoolMatchRun> {
  return apiJson<PoolMatchRun>(`/jobs/${jobId}/pool-matches`, { method: "POST" });
}

export function getPoolMatchRun(jobId: string | number): Promise<PoolMatchRun> {
  return apiJson<PoolMatchRun>(`/jobs/${jobId}/pool-matches/run`);
}

export function listPoolMatches(jobId: string | number): Promise<PoolMatchList> {
  return apiJson<PoolMatchList>(`/jobs/${jobId}/pool-matches`);
}

export function addPoolMatch(
  jobId: string | number,
  matchId: number,
): Promise<PoolMatchAddResult> {
  return apiJson<PoolMatchAddResult>(`/jobs/${jobId}/pool-matches/${matchId}/add`, {
    method: "POST",
  });
}

export function dismissPoolMatch(jobId: string | number, matchId: number): Promise<unknown> {
  return apiJson(`/jobs/${jobId}/pool-matches/${matchId}/dismiss`, { method: "POST" });
}
