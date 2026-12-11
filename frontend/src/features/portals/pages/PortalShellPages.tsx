import { useAuth } from "../../auth/context/AuthContext";

interface PortalCardProps {
  title: string;
  subtitle: string;
}

function RolePortalCard({ title, subtitle }: PortalCardProps) {
  const { user } = useAuth();
  return (
    <section className="card">
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <p className="muted">{subtitle}</p>
      {user && (
        <p style={{ marginBottom: 0 }}>
          Signed in as <strong>{user.full_name}</strong> ({user.email}) — Role:{" "}
          <strong>{user.role}</strong>
        </p>
      )}
    </section>
  );
}

export function UniversityPortalPage() {
  return (
    <RolePortalCard
      title="University Portal"
      subtitle="Workspace for university administrators and faculty supervisors coordinating student internships."
    />
  );
}

export function OrganizationPortalPage() {
  return (
    <RolePortalCard
      title="Organization Portal"
      subtitle="Workspace for host organization administrators and workplace mentors guiding student interns."
    />
  );
}

export function StudentPortalPage() {
  return (
    <RolePortalCard
      title="Student Portal"
      subtitle="Dedicated student workspace for internship onboarding, supervision coordination, and placement readiness."
    />
  );
}
