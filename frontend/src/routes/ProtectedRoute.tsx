import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { LoadingState } from "../components/ui/StateDisplay";
import { useAuth } from "../features/auth/context/AuthContext";
import { getPortalPathForRole, type UserRole } from "../types/api";

interface ProtectedRouteProps {
  allowedRoles?: readonly UserRole[];
  loginPath?: string;
  children: ReactNode;
}

/**
 * Frontend route and role guard (backend authorization remains authoritative).
 */
export function ProtectedRoute({
  allowedRoles,
  loginPath = "/login",
  children,
}: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingState message="Verifying your session..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={loginPath} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getPortalPathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
