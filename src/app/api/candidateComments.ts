import { apiFormData } from "./client";

export type CandidateCommentAttachmentUploadResponse = {
  gcs_url: string;
  filename?: string;
  content_type?: string;
};

export async function uploadCandidateCommentAttachment(
  candidateId: number,
  file: File,
): Promise<CandidateCommentAttachmentUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiFormData<CandidateCommentAttachmentUploadResponse>(
    `/candidates/${candidateId}/comments/attachments`,
    formData,
  );
}

