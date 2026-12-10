import { apiClient } from "../../../services/apiClient";
import type { HealthResponse } from "../../../types/api";

export const healthApi = {
  getHealth: (signal?: AbortSignal) => apiClient.get<HealthResponse>("/health", { signal }),
};
