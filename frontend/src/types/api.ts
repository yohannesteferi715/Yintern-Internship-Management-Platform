export type UserRole =
  | "SUPER_ADMIN"
  | "PLATFORM_ADMIN"
  | "UNIVERSITY_ADMIN"
  | "UNIVERSITY_SUPERVISOR"
  | "ORGANIZATION_ADMIN"
  | "WORKPLACE_MENTOR"
  | "STUDENT";

export type UserStatus = "PENDING_ACTIVATION" | "ACTIVE" | "DEACTIVATED" | "SUSPENDED";

export type CodePurpose = "ACTIVATION" | "RESET";

export type AdminStatusAction = "SUSPEND" | "DEACTIVATE" | "REACTIVATE";

export type InstitutionStatus = "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";

export type InstitutionType = "UNIVERSITY" | "ORGANIZATION";

export type VerificationDecision = "APPROVE" | "REJECT";

export interface HealthResponse {
  status: "ok" | "degraded";
  environment: string;
  database: "connected" | "disconnected";
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    request_id?: string;
    details?: unknown;
  };
}

export interface UserPublic {
  id: string;
  email: string;
  full_name: string;
  position?: string | null;
  role: UserRole;
  status: UserStatus;
  university_id?: string | null;
  organization_id?: string | null;
  status_changed_at: string | null;
  status_reason: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  expires_at: string;
  user: UserPublic;
}

export interface ActivateAccountRequest {
  email: string;
  code: string;
  new_password: string;
}

export interface ResetPasswordRequest {
  email: string;
  code: string;
  new_password: string;
}

export interface MessageResponse {
  message: string;
}

export interface AdminCreateRequest {
  email: string;
  full_name: string;
  role: "PLATFORM_ADMIN" | "SUPER_ADMIN";
}

export interface AdminCreateResponse {
  user: UserPublic;
  activation_code: string;
  expires_at: string;
}

export interface CodeIssueResponse {
  user_id: string;
  purpose: CodePurpose;
  code: string;
  expires_at: string;
}

export interface AdminStatusUpdateRequest {
  action: AdminStatusAction;
  reason: string;
}

export interface AdminListResponse {
  items: UserPublic[];
  total: number;
  page: number;
  page_size: number;
}

export interface AdminOverviewResponse {
  message: string;
  caller_role: UserRole;
  can_manage_administrators: boolean;
  note: string;
}

export interface InstitutionProfileFields {
  name: string;
  country: string;
  city: string;
  official_email: string;
  phone: string;
  website?: string | null;
  registration_no: string;
  description?: string | null;
}

export interface UniversityPublic {
  id: string;
  name: string;
  country: string;
  city: string;
  official_email: string;
  phone: string;
  website: string | null;
  registration_no: string;
  description: string | null;
  status: InstitutionStatus;
  submitted_at: string;
  reviewed_at: string | null;
  review_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationPublic {
  id: string;
  name: string;
  country: string;
  city: string;
  official_email: string;
  phone: string;
  website: string | null;
  registration_no: string;
  industry: string | null;
  description: string | null;
  status: InstitutionStatus;
  submitted_at: string;
  reviewed_at: string | null;
  review_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface UniversityRegistrationRequest extends InstitutionProfileFields {
  admin_full_name: string;
  admin_position: string;
  admin_email: string;
  admin_password: string;
}

export interface OrganizationRegistrationRequest extends UniversityRegistrationRequest {
  industry?: string | null;
}

export interface UniversityRegistrationResponse {
  university: UniversityPublic;
  admin_user: UserPublic;
}

export interface OrganizationRegistrationResponse {
  organization: OrganizationPublic;
  admin_user: UserPublic;
}

export interface DuplicateInstitutionWarning {
  id: string;
  name: string;
  registration_no: string;
  status: InstitutionStatus;
  matched_on: ("name" | "registration_no")[];
}

export interface PrimaryAdminSummary {
  id: string;
  full_name: string;
  email: string;
  position: string | null;
  status: UserStatus;
}

export interface InstitutionVerificationItem {
  id: string;
  institution_type: InstitutionType;
  name: string;
  country: string;
  city: string;
  official_email: string;
  phone: string;
  website: string | null;
  registration_no: string;
  industry: string | null;
  description: string | null;
  status: InstitutionStatus;
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_reason: string | null;
  primary_admin: PrimaryAdminSummary | null;
  duplicate_warnings: DuplicateInstitutionWarning[];
}

export interface InstitutionVerificationListResponse {
  items: InstitutionVerificationItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface InstitutionReviewRequest {
  decision: VerificationDecision;
  reason?: string | null;
}

export interface DepartmentPublic {
  id: string;
  university_id: string;
  name: string;
  code: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DepartmentListResponse {
  items: DepartmentPublic[];
  total: number;
}

export interface MentorPublic {
  id: string;
  user_id: string;
  organization_id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  phone: string | null;
  user_status: UserStatus;
  status_reason: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MentorCreateRequest {
  email: string;
  full_name: string;
  job_title?: string | null;
  phone?: string | null;
}

export interface MentorCreateResponse {
  mentor: MentorPublic;
  activation_code: string;
  expires_at: string;
}

export interface MentorListResponse {
  items: MentorPublic[];
  total: number;
  page: number;
  page_size: number;
}

export type SupervisorExportFormat = "csv" | "xlsx";

export interface SupervisorPublic {
  id: string;
  user_id: string;
  university_id: string;
  university_name?: string | null;
  department_id: string;
  department_name: string;
  supervisor_code: string;
  full_name: string;
  email: string;
  phone: string | null;
  user_status: UserStatus;
  status_reason: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupervisorCreateRequest {
  supervisor_code: string;
  full_name: string;
  department_id: string;
  email: string;
  phone?: string | null;
}

export interface SupervisorCreateResponse {
  supervisor: SupervisorPublic;
  activation_code: string;
  expires_at: string;
}

export interface SupervisorStatusResponse {
  supervisor: SupervisorPublic;
  closed_link_count: number;
}

export interface SupervisorListResponse {
  items: SupervisorPublic[];
  total: number;
  page: number;
  page_size: number;
}

export interface EnrolledStudentPublic {
  id: string;
  user_id: string;
  membership_id: string;
  university_id: string;
  department_id: string;
  department_name: string;
  student_code: string;
  full_name: string;
  email: string;
  batch: string;
  phone: string | null;
  user_status: UserStatus;
  status_reason: string | null;
  linked_supervisor_name: string | null;
  linked_supervisor_code: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrolledStudentCreateRequest {
  student_code: string;
  full_name: string;
  email: string;
  department_id: string;
  batch: string;
  phone?: string | null;
}

export interface EnrolledStudentCreateResponse {
  student: EnrolledStudentPublic;
  activation_code: string;
  expires_at: string;
}

export interface EnrolledStudentListResponse {
  items: EnrolledStudentPublic[];
  total: number;
  page: number;
  page_size: number;
}

export interface BulkStudentCreatedRow {
  row_number: number;
  student: EnrolledStudentPublic;
  activation_code: string;
  expires_at: string;
}

export interface BulkStudentErrorRow {
  row_number: number;
  student_code: string | null;
  email: string | null;
  field: string | null;
  message: string;
}

export interface BulkStudentUploadResponse {
  total_rows: number;
  created_count: number;
  failed_count: number;
  created: BulkStudentCreatedRow[];
  errors: BulkStudentErrorRow[];
}

export interface EligibleSupervisorOption {
  id: string;
  supervisor_code: string;
  full_name: string;
  email: string;
  department_id: string;
  department_name: string;
  is_own_department: boolean;
}

export interface EligibleSupervisorListResponse {
  items: EligibleSupervisorOption[];
  total: number;
}

export interface SupervisorLinkRecord {
  id: string;
  supervisor_id: string;
  supervisor_code: string;
  supervisor_name: string;
  supervisor_email: string;
  department_name: string;
  linked_at: string;
  ended_at: string | null;
  end_reason: string | null;
}

export type StudentAccountType = "INSTITUTIONAL" | "INDEPENDENT";

export interface StudentPortalProfile {
  id: string;
  user_id: string;
  account_type: StudentAccountType;
  membership_id: string | null;
  email: string;
  full_name: string;
  phone: string | null;
  bio: string | null;
  skills: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  university_id: string | null;
  university_name: string | null;
  department_id: string | null;
  department_name: string | null;
  student_code: string | null;
  batch: string | null;
  current_supervisor_link: SupervisorLinkRecord | null;
  supervisor_link_history: SupervisorLinkRecord[];
  created_at: string;
  updated_at: string;
}

export interface IndependentStudentRegisterRequest {
  full_name: string;
  email: string;
  password: string;
  phone?: string | null;
}

export interface IndependentStudentRegisterResponse {
  user: UserPublic;
  profile: StudentPortalProfile;
}

export interface StudentProfileUpdateRequest {
  full_name?: string;
  phone?: string | null;
  bio?: string | null;
  skills?: string | null;
  github_url?: string | null;
  linkedin_url?: string | null;
}

export interface SupervisorLinkCreateRequest {
  supervisor_id?: string | null;
  supervisor_code?: string | null;
  acknowledge_privacy_notice: boolean;
}

export function getPortalPathForRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
    case "PLATFORM_ADMIN":
      return "/admin";
    case "UNIVERSITY_ADMIN":
    case "UNIVERSITY_SUPERVISOR":
      return "/university";
    case "ORGANIZATION_ADMIN":
    case "WORKPLACE_MENTOR":
      return "/organization";
    case "STUDENT":
      return "/student";
  }
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "PLATFORM_ADMIN":
      return "Platform Admin";
    case "UNIVERSITY_ADMIN":
      return "University Admin";
    case "UNIVERSITY_SUPERVISOR":
      return "University Supervisor";
    case "ORGANIZATION_ADMIN":
      return "Organization Admin";
    case "WORKPLACE_MENTOR":
      return "Workplace Mentor";
    case "STUDENT":
      return "Student";
  }
}

export function formatUserStatusLabel(status: UserStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "PENDING_ACTIVATION":
      return "Pending Activation";
    case "SUSPENDED":
      return "Suspended";
    case "DEACTIVATED":
      return "Deactivated";
  }
}

export function getUserStatusBadgeVariant(status: UserStatus): "success" | "warning" | "error" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "PENDING_ACTIVATION":
    case "SUSPENDED":
      return "warning";
    case "DEACTIVATED":
      return "error";
  }
}
