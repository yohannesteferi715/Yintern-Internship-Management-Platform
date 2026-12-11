import { apiClient } from "../../../services/apiClient";
import type {
  CodeIssueResponse,
  InstitutionProfileFields,
  MentorCreateRequest,
  MentorCreateResponse,
  MentorListResponse,
  MentorPublic,
  OrganizationPublic,
  UserStatus,
} from "../../../types/api";

export interface OrganizationProfileUpdatePayload extends Partial<InstitutionProfileFields> {
  industry?: string | null;
}

export const organizationApi = {
  getMe: (signal?: AbortSignal) =>
    apiClient.get<OrganizationPublic>("/organization/me", { signal }),

  updateMe: (payload: OrganizationProfileUpdatePayload) =>
    apiClient.patch<OrganizationPublic>("/organization/me", payload),

  resubmitMe: (payload: OrganizationProfileUpdatePayload) =>
    apiClient.post<OrganizationPublic>("/organization/me/resubmit", payload),

  getMyMentorProfile: (signal?: AbortSignal) =>
    apiClient.get<MentorPublic>("/organization/mentors/me", { signal }),

  listMentors: (
    params: { status?: UserStatus; search?: string; page?: number; pageSize?: number } = {},
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams();
    if (params.status) {
      query.set("status", params.status);
    }
    if (params.search?.trim()) {
      query.set("search", params.search.trim());
    }
    if (params.page) {
      query.set("page", String(params.page));
    }
    if (params.pageSize) {
      query.set("page_size", String(params.pageSize));
    }
    const qs = query.toString();
    return apiClient.get<MentorListResponse>(
      `/organization/mentors${qs ? `?${qs}` : ""}`,
      { signal }
    );
  },

  createMentor: (payload: MentorCreateRequest) =>
    apiClient.post<MentorCreateResponse>("/organization/mentors", payload),

  updateMentor: (
    mentorId: string,
    payload: { full_name?: string; job_title?: string | null; phone?: string | null }
  ) => apiClient.patch<MentorPublic>(`/organization/mentors/${mentorId}`, payload),

  regenerateActivationCode: (mentorId: string) =>
    apiClient.post<CodeIssueResponse>(
      `/organization/mentors/${mentorId}/regenerate-activation-code`
    ),

  issueResetCode: (mentorId: string) =>
    apiClient.post<CodeIssueResponse>(`/organization/mentors/${mentorId}/issue-reset-code`),

  deactivateMentor: (mentorId: string, reason: string) =>
    apiClient.post<MentorPublic>(`/organization/mentors/${mentorId}/deactivate`, { reason }),

  reactivateMentor: (mentorId: string, reason: string) =>
    apiClient.post<MentorPublic>(`/organization/mentors/${mentorId}/reactivate`, { reason }),
};
