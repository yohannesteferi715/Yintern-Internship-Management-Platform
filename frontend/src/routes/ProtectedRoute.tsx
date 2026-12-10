import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import type { UserRole } from "../types/api";

interface ProtectedRouteProps {
  isAuthenticated: boolean;
  userRole?: UserRole;
  allowedRoles?: readonly UserRole[];
  redirectTo?: string;
  children: ReactNode;
}

/**
 * Frontend route guard boundary (backend authorization remains authoritative).
 * Wired to live session state in Stage 03 (Authentication & Authorization).
 */
export function ProtectedRoute({
  isAuthenticated,
  userRole,
  allowedRoles,
  redirectTo = "/",
  children,
}: ProtectedRouteProps) {
  if (!isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  if (allowedRoles && (!userRole || !allowedRoles.includes(userRole))) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}
