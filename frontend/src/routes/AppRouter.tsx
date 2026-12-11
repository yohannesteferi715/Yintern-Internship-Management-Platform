import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { EmptyState } from "../components/ui/StateDisplay";
import { AdminPortalPage } from "../features/admin/pages/AdminPortalPage";
import { ActivateAccountPage } from "../features/auth/pages/ActivateAccountPage";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { FoundationStatusPage } from "../features/health/pages/FoundationStatusPage";
import { LandingPage } from "../features/landing/pages/LandingPage";
import {
  OrganizationPortalPage,
  StudentPortalPage,
  UniversityPortalPage,
} from "../features/portals/pages/PortalShellPages";
import { ProtectedRoute } from "./ProtectedRoute";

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
        <Route path="/" element={<LandingPage />} />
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
                description="The page you requested could not be found."
              />
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
