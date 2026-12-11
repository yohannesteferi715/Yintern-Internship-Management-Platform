import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { configureApiAuth } from "../../../services/apiClient";
import type { LoginRequest, UserPublic } from "../../../types/api";
import { authApi } from "../api/authApi";

const SESSION_TOKEN_KEY = "internship_platform_session_token";

export type LoginPortalMode = "member" | "admin";

interface AuthContextValue {
  user: UserPublic | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signIn: (payload: LoginRequest, mode?: LoginPortalMode) => Promise<UserPublic>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const tokenRef = useRef<string | null>(sessionStorage.getItem(SESSION_TOKEN_KEY));
  const [user, setUser] = useState<UserPublic | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(tokenRef.current));

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    configureApiAuth(() => tokenRef.current, clearSession);
  }, [clearSession]);

  useEffect(() => {
    if (!tokenRef.current) {
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    setIsLoading(true);
    authApi
      .me(controller.signal)
      .then((currentUser) => {
        setUser(currentUser);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        clearSession();
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [clearSession]);

  const signIn = useCallback(
    async (payload: LoginRequest, mode: LoginPortalMode = "member"): Promise<UserPublic> => {
      const response =
        mode === "admin"
          ? await authApi.adminLogin(payload)
          : await authApi.memberLogin(payload);
      tokenRef.current = response.access_token;
      sessionStorage.setItem(SESSION_TOKEN_KEY, response.access_token);
      setUser(response.user);
      return response.user;
    },
    []
  );

  const signOut = useCallback(async (): Promise<void> => {
    try {
      if (tokenRef.current) {
        await authApi.logout();
      }
    } catch {
      // Clear local session state even if server already revoked/expired the token.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      signIn,
      signOut,
    }),
    [user, isLoading, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
