import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { EmptyState } from "../components/ui/StateDisplay";
import { AdminPortalPage } from "../features/admin/pages/AdminPortalPage";
import { useAuth } from "../features/auth/context/AuthContext";
import { ActivateAccountPage } from "../features/auth/pages/ActivateAccountPage";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { FoundationStatusPage } from "../features/health/pages/FoundationStatusPage";
import {
  OrganizationPortalPage,
  StudentPortalPage,
  UniversityPortalPage,
} from "../features/portals/pages/PortalShellPages";
import { getPortalPathForRole } from "../types/api";
import { ProtectedRoute } from "./ProtectedRoute";

function RootRedirect() {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return null;
  }
  if (isAuthenticated && user) {
    return <Navigate to={getPortalPathForRole(user.role)} replace />;
  }
  return <Navigate to="/login" replace />;
}

function PortalShellLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/activate" element={<ActivateAccountPage mode="activate" />} />
        <Route path="/reset-password" element={<ActivateAccountPage mode="reset" />} />

        <Route element={<PortalShellLayout />}>
          <Route path="/status" element={<FoundationStatusPage />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["SUPER_ADMIN", "PLATFORM_ADMIN"]}>
                <AdminPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/university"
            element={
              <ProtectedRoute allowedRoles={["UNIVERSITY_ADMIN", "UNIVERSITY_SUPERVISOR"]}>
                <UniversityPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/organization"
            element={
              <ProtectedRoute allowedRoles={["ORGANIZATION_ADMIN", "WORKPLACE_MENTOR"]}>
                <OrganizationPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student"
            element={
              <ProtectedRoute allowedRoles={["STUDENT"]}>
                <StudentPortalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={
              <EmptyState
                title="Page not found"
                description="The requested route does not exist in this V0 build."
              />
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
