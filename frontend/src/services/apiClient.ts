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

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(/\/+$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    let code = `HTTP_${response.status}`;
    try {
      const payload = (await response.json()) as Partial<ApiErrorPayload>;
      if (payload.error) {
        message = payload.error.message;
        code = payload.error.code;
      }
    } catch {
      // Preserve fallback HTTP error message when response body is not JSON.
    }
    throw new ApiClientError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(path: string, init?: RequestInit) =>
    request<T>(path, { ...init, method: "GET" }),
};
