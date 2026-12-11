import { apiClient } from "../../../services/apiClient";
import type {
  ActivateAccountRequest,
  LoginRequest,
  LoginResponse,
  MessageResponse,
  ResetPasswordRequest,
  UserPublic,
} from "../../../types/api";

export const authApi = {
  login: (payload: LoginRequest) => apiClient.post<LoginResponse>("/auth/login", payload),
  logout: () => apiClient.post<MessageResponse>("/auth/logout"),
  me: (signal?: AbortSignal) => apiClient.get<UserPublic>("/auth/me", { signal }),
  activateAccount: (payload: ActivateAccountRequest) =>
    apiClient.post<UserPublic>("/auth/activate", payload),
  resetPasswordWithCode: (payload: ResetPasswordRequest) =>
    apiClient.post<MessageResponse>("/auth/reset-password", payload),
};
