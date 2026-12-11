import { apiClient } from "../../../services/apiClient";
import type {
  BulkStudentUploadResponse,
  CodeIssueResponse,
  EnrolledStudentCreateRequest,
  EnrolledStudentCreateResponse,
  EnrolledStudentListResponse,
  EnrolledStudentPublic,
  SupervisorCreateRequest,
  SupervisorCreateResponse,
  SupervisorExportFormat,
  SupervisorListResponse,
  SupervisorPublic,
  SupervisorStatusResponse,
  UserStatus,
} from "../../../types/api";

export const enrollmentApi = {
  getOwnSupervisorProfile: (signal?: AbortSignal) =>
    apiClient.get<SupervisorPublic>("/university/supervisors/me", { signal }),

  listSupervisors: (
    params: {
      departmentId?: string;
      status?: UserStatus;
      search?: string;
      page?: number;
      pageSize?: number;
    } = {},
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams();
    if (params.departmentId) query.set("department_id", params.departmentId);
    if (params.status) query.set("status", params.status);
    if (params.search?.trim()) query.set("search", params.search.trim());
    if (params.page) query.set("page", String(params.page));
    if (params.pageSize) query.set("page_size", String(params.pageSize));
    const qs = query.toString();
    return apiClient.get<SupervisorListResponse>(
      `/university/supervisors${qs ? `?${qs}` : ""}`,
      { signal }
    );
  },

  createSupervisor: (payload: SupervisorCreateRequest) =>
    apiClient.post<SupervisorCreateResponse>("/university/supervisors", payload),

  updateSupervisor: (
    supervisorId: string,
    payload: {
      supervisor_code?: string;
      full_name?: string;
      department_id?: string;
      phone?: string | null;
    }
  ) => apiClient.patch<SupervisorPublic>(`/university/supervisors/${supervisorId}`, payload),

  regenerateSupervisorCode: (supervisorId: string) =>
    apiClient.post<CodeIssueResponse>(
      `/university/supervisors/${supervisorId}/regenerate-activation-code`
    ),

  issueSupervisorResetCode: (supervisorId: string) =>
    apiClient.post<CodeIssueResponse>(`/university/supervisors/${supervisorId}/issue-reset-code`),

  deactivateSupervisor: (supervisorId: string, reason: string) =>
    apiClient.post<SupervisorStatusResponse>(
      `/university/supervisors/${supervisorId}/deactivate`,
      { reason }
    ),

  reactivateSupervisor: (supervisorId: string, reason: string) =>
    apiClient.post<SupervisorStatusResponse>(
      `/university/supervisors/${supervisorId}/reactivate`,
      { reason }
    ),

  exportSupervisors: (format: SupervisorExportFormat, departmentId?: string) => {
    const query = new URLSearchParams({ format });
    if (departmentId) query.set("department_id", departmentId);
    const filename = format === "csv" ? "supervisors.csv" : "supervisors.xlsx";
    return apiClient.download(`/university/supervisors/export?${query.toString()}`, filename);
  },

  listStudents: (
    params: {
      departmentId?: string;
      batch?: string;
      status?: UserStatus;
      search?: string;
      page?: number;
      pageSize?: number;
    } = {},
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams();
    if (params.departmentId) query.set("department_id", params.departmentId);
    if (params.batch?.trim()) query.set("batch", params.batch.trim());
    if (params.status) query.set("status", params.status);
    if (params.search?.trim()) query.set("search", params.search.trim());
    if (params.page) query.set("page", String(params.page));
    if (params.pageSize) query.set("page_size", String(params.pageSize));
    const qs = query.toString();
    return apiClient.get<EnrolledStudentListResponse>(
      `/university/students${qs ? `?${qs}` : ""}`,
      { signal }
    );
  },

  createStudent: (payload: EnrolledStudentCreateRequest) =>
    apiClient.post<EnrolledStudentCreateResponse>("/university/students", payload),

  downloadStudentBulkTemplate: (format: SupervisorExportFormat) => {
    const filename =
      format === "csv" ? "student_enrollment_template.csv" : "student_enrollment_template.xlsx";
    return apiClient.download(`/university/students/bulk-template?format=${format}`, filename);
  },

  bulkUploadStudents: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.postForm<BulkStudentUploadResponse>("/university/students/bulk", formData);
  },

  updateStudent: (
    studentId: string,
    payload: {
      student_code?: string;
      full_name?: string;
      department_id?: string;
      batch?: string;
      phone?: string | null;
    }
  ) => apiClient.patch<EnrolledStudentPublic>(`/university/students/${studentId}`, payload),

  regenerateStudentCode: (studentId: string) =>
    apiClient.post<CodeIssueResponse>(
      `/university/students/${studentId}/regenerate-activation-code`
    ),

  issueStudentResetCode: (studentId: string) =>
    apiClient.post<CodeIssueResponse>(`/university/students/${studentId}/issue-reset-code`),

  deactivateStudent: (studentId: string, reason: string) =>
    apiClient.post<EnrolledStudentPublic>(`/university/students/${studentId}/deactivate`, {
      reason,
    }),

  reactivateStudent: (studentId: string, reason: string) =>
    apiClient.post<EnrolledStudentPublic>(`/university/students/${studentId}/reactivate`, {
      reason,
    }),
};
