import { apiClient } from "../../../services/apiClient";
import type {
  DepartmentListResponse,
  DepartmentPublic,
  InstitutionProfileFields,
  UniversityPublic,
} from "../../../types/api";

export const universityApi = {
  getMe: (signal?: AbortSignal) => apiClient.get<UniversityPublic>("/university/me", { signal }),

  updateMe: (payload: Partial<InstitutionProfileFields>) =>
    apiClient.patch<UniversityPublic>("/university/me", payload),

  resubmitMe: (payload: Partial<InstitutionProfileFields>) =>
    apiClient.post<UniversityPublic>("/university/me/resubmit", payload),

  listDepartments: (
    params: { includeInactive?: boolean; search?: string } = {},
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams();
    if (params.includeInactive) {
      query.set("include_inactive", "true");
    }
    if (params.search?.trim()) {
      query.set("search", params.search.trim());
    }
    const qs = query.toString();
    return apiClient.get<DepartmentListResponse>(
      `/university/departments${qs ? `?${qs}` : ""}`,
      { signal }
    );
  },

  createDepartment: (payload: { name: string; code?: string | null }) =>
    apiClient.post<DepartmentPublic>("/university/departments", payload),

  updateDepartment: (departmentId: string, payload: { name?: string; code?: string | null }) =>
    apiClient.patch<DepartmentPublic>(`/university/departments/${departmentId}`, payload),

  deactivateDepartment: (departmentId: string) =>
    apiClient.post<DepartmentPublic>(`/university/departments/${departmentId}/deactivate`),

  reactivateDepartment: (departmentId: string) =>
    apiClient.post<DepartmentPublic>(`/university/departments/${departmentId}/reactivate`),
};
