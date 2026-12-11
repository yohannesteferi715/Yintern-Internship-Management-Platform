import type { ApiErrorPayload } from "../types/api";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(/\/+$/, "");

let tokenProvider: (() => string | null) | null = null;
let sessionInvalidHandler: (() => void) | null = null;

export function configureApiAuth(
  getToken: () => string | null,
  onSessionInvalid: () => void
): void {
  tokenProvider = getToken;
  sessionInvalidHandler = onSessionInvalid;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const token = tokenProvider ? tokenProvider() : null;

  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    let code = `HTTP_${response.status}`;
    try {
      const payload = (await response.json()) as Partial<ApiErrorPayload>;
      if (payload.error) {
        message = payload.error.message;
        code = payload.error.code;
        if (code === "VALIDATION_ERROR" && Array.isArray(payload.error.details) && payload.error.details.length > 0) {
          const first = payload.error.details[0] as { msg?: unknown; loc?: unknown };
          if (typeof first?.msg === "string" && first.msg.trim()) {
            const cleanMsg = first.msg.replace(/^Value error,\s*/i, "");
            message = cleanMsg;
          }
        }
      }
    } catch {
      // Preserve fallback HTTP error message when response body is not JSON.
    }

    if (
      sessionInvalidHandler &&
      token &&
      (response.status === 401 || code === "ACCOUNT_INACTIVE")
    ) {
      sessionInvalidHandler();
    }

    throw new ApiClientError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(path: string, init?: RequestInit) =>
    request<T>(path, { ...init, method: "GET" }),
  post: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, {
      ...init,
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  postForm: <T>(path: string, formData: FormData, init?: RequestInit) =>
    request<T>(path, {
      ...init,
      method: "POST",
      body: formData,
    }),
  patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, {
      ...init,
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  download: async (path: string, fallbackFilename: string): Promise<void> => {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const token = tokenProvider ? tokenProvider() : null;
    const headers = new Headers();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      method: "GET",
      headers,
    });
    if (!response.ok) {
      let message = `Export failed with status ${response.status}`;
      let code = `HTTP_${response.status}`;
      try {
        const payload = (await response.json()) as Partial<ApiErrorPayload>;
        if (payload.error) {
          message = payload.error.message;
          code = payload.error.code;
        }
      } catch {
        // Keep fallback status message
      }
      if (sessionInvalidHandler && token && (response.status === 401 || code === "ACCOUNT_INACTIVE")) {
        sessionInvalidHandler();
      }
      throw new ApiClientError(message, response.status, code);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fallbackFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
