import { apiClient } from "../../../services/apiClient";
import type {
  InstitutionReviewRequest,
  InstitutionStatus,
  InstitutionType,
  InstitutionVerificationItem,
  InstitutionVerificationListResponse,
  OrganizationRegistrationRequest,
  OrganizationRegistrationResponse,
  UniversityRegistrationRequest,
  UniversityRegistrationResponse,
} from "../../../types/api";

export interface ListVerificationParams {
  institutionType?: InstitutionType;
  status?: InstitutionStatus;
  search?: string;
  page?: number;
  pageSize?: number;
}

export const institutionApi = {
  registerUniversity: (payload: UniversityRegistrationRequest) =>
    apiClient.post<UniversityRegistrationResponse>("/institutions/universities/register", payload),

  registerOrganization: (payload: OrganizationRegistrationRequest) =>
    apiClient.post<OrganizationRegistrationResponse>(
      "/institutions/organizations/register",
      payload
    ),

  listVerificationQueue: (params: ListVerificationParams = {}, signal?: AbortSignal) => {
    const query = new URLSearchParams();
    if (params.institutionType) {
      query.set("institution_type", params.institutionType);
    }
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
    return apiClient.get<InstitutionVerificationListResponse>(
      `/admin/institutions${qs ? `?${qs}` : ""}`,
      { signal }
    );
  },

  reviewInstitution: (
    institutionType: InstitutionType,
    institutionId: string,
    payload: InstitutionReviewRequest
  ) =>
    apiClient.post<InstitutionVerificationItem>(
      `/admin/institutions/${institutionType}/${institutionId}/review`,
      payload
    ),
};
