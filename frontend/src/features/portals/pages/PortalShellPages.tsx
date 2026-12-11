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
      subtitle="Authenticated university administrator and supervisor workspace (Stages 04, 05, and 11)."
    />
  );
}

export function OrganizationPortalPage() {
  return (
    <RolePortalCard
      title="Organization Portal"
      subtitle="Authenticated organization administrator and workplace mentor workspace (Stages 04, 06, 08, 09, and 10)."
    />
  );
}

export function StudentPortalPage() {
  return (
    <RolePortalCard
      title="Student Portal"
      subtitle="Authenticated student profile, supervisor selection, discovery, and placement workspace (Stages 05, 07, 09, and 10)."
    />
  );
}
