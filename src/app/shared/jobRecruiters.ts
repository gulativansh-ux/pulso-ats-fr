export type RecruiterAssignmentOut = {
  recruiter_id: number;
  name: string;
};

/** Recruiter fields returned on job list/detail endpoints. */
export type JobRecruitersFields = {
  recruiter_id?: number | null;
  recruiter_name?: string | null;
  recruiter_ids?: number[] | null;
  recruiters?: RecruiterAssignmentOut[] | null;
  recruiter_names?: string[] | null;
};

export function formatJobRecruitersDisplay(
  job: JobRecruitersFields | null | undefined,
): string {
  if (!job) return "";
  const fromNames = job.recruiter_names
    ?.map((n) => n.trim())
    .filter(Boolean);
  if (fromNames?.length) return fromNames.join(", ");
  const fromRecruiters = job.recruiters
    ?.map((r) => r.name?.trim())
    .filter(Boolean);
  if (fromRecruiters?.length) return fromRecruiters.join(", ");
  return job.recruiter_name?.trim() ?? "";
}

export function recruiterIdsFromJob(
  job: JobRecruitersFields | null | undefined,
): string[] {
  if (!job) return [];
  if (Array.isArray(job.recruiter_ids) && job.recruiter_ids.length > 0) {
    return job.recruiter_ids
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id))
      .map(String);
  }
  if (Array.isArray(job.recruiters) && job.recruiters.length > 0) {
    return job.recruiters
      .map((r) => Number(r.recruiter_id))
      .filter((id) => Number.isFinite(id))
      .map(String);
  }
  if (job.recruiter_id != null && !Number.isNaN(Number(job.recruiter_id))) {
    return [String(job.recruiter_id)];
  }
  return [];
}

/** Comma-separated legacy `recruiter_name` or explicit `recruiter_names`. */
export function pendingRecruiterNamesFromJob(
  job: JobRecruitersFields,
): string[] | null {
  if (recruiterIdsFromJob(job).length > 0) return null;
  if (Array.isArray(job.recruiter_names) && job.recruiter_names.length > 0) {
    return job.recruiter_names.map((n) => n.trim()).filter(Boolean);
  }
  const legacy = job.recruiter_name?.trim();
  if (!legacy) return null;
  return legacy
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveRecruiterIdsByNames(
  names: string[],
  catalog: Array<{ recruiter_id: number; name: string }>,
): string[] {
  const ids: string[] = [];
  for (const name of names) {
    const match = catalog.find(
      (r) => r.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (match && !ids.includes(String(match.recruiter_id))) {
      ids.push(String(match.recruiter_id));
    }
  }
  return ids;
}

export function parseRecruiterIdsForApi(
  recruiterIds: string[],
): number[] {
  return recruiterIds
    .map((id) => parseInt(id, 10))
    .filter((id) => Number.isFinite(id));
}
