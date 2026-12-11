import { apiClient } from "../../../services/apiClient";
import type {
  AdminCreateRequest,
  AdminCreateResponse,
  AdminListResponse,
  AdminOverviewResponse,
  AdminStatusUpdateRequest,
  CodeIssueResponse,
  UserPublic,
  UserStatus,
} from "../../../types/api";

export interface ListAdminsParams {
  status?: UserStatus;
  search?: string;
  page?: number;
  pageSize?: number;
}

export const adminApi = {
  getOverview: (signal?: AbortSignal) =>
    apiClient.get<AdminOverviewResponse>("/admin/overview", { signal }),

  listAdmins: (params: ListAdminsParams = {}, signal?: AbortSignal) => {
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
    return apiClient.get<AdminListResponse>(`/admin/users${qs ? `?${qs}` : ""}`, { signal });
  },

  createAdmin: (payload: AdminCreateRequest) =>
    apiClient.post<AdminCreateResponse>("/admin/users", payload),

  regenerateActivationCode: (userId: string) =>
    apiClient.post<CodeIssueResponse>(`/admin/users/${userId}/regenerate-activation-code`),

  issueResetCode: (userId: string) =>
    apiClient.post<CodeIssueResponse>(`/admin/users/${userId}/issue-reset-code`),

  updateAdminStatus: (userId: string, payload: AdminStatusUpdateRequest) =>
    apiClient.post<UserPublic>(`/admin/users/${userId}/status`, payload),
};
