import { apiClient } from "../../../services/apiClient";
import type {
  EligibleSupervisorListResponse,
  IndependentStudentRegisterRequest,
  IndependentStudentRegisterResponse,
  StudentPortalProfile,
  StudentProfileUpdateRequest,
  SupervisorLinkCreateRequest,
} from "../../../types/api";

export const studentApi = {
  registerIndependent: (payload: IndependentStudentRegisterRequest) =>
    apiClient.post<IndependentStudentRegisterResponse>("/student/register", payload),

  getMyProfile: (signal?: AbortSignal) =>
    apiClient.get<StudentPortalProfile>("/student/me", { signal }),

  updateMyProfile: (payload: StudentProfileUpdateRequest) =>
    apiClient.patch<StudentPortalProfile>("/student/me", payload),

  listEligibleSupervisors: (search?: string, signal?: AbortSignal) => {
    const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return apiClient.get<EligibleSupervisorListResponse>(`/student/supervisors${qs}`, {
      signal,
    });
  },

  linkSupervisor: (payload: SupervisorLinkCreateRequest) =>
    apiClient.post<StudentPortalProfile>("/student/me/supervisor-link", payload),
};
