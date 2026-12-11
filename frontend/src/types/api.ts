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
  role: UserRole;
  status: UserStatus;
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
