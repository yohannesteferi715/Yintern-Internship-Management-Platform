import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { EmptyState } from "../components/ui/StateDisplay";
import { FoundationStatusPage } from "../features/health/pages/FoundationStatusPage";

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<FoundationStatusPage />} />
          <Route
            path="*"
            element={
              <EmptyState
                title="Page not found"
                description="The requested portal route does not exist yet in this V0 foundation build."
              />
            }
          />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
