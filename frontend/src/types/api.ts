export type UserRole =
  | "SUPER_ADMIN"
  | "PLATFORM_ADMIN"
  | "UNIVERSITY_ADMIN"
  | "UNIVERSITY_SUPERVISOR"
  | "ORGANIZATION_ADMIN"
  | "WORKPLACE_MENTOR"
  | "STUDENT";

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
