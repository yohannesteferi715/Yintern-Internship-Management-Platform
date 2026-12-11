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
