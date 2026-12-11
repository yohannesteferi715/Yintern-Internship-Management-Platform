export type ModuleIconKey =
  | "student"
  | "university"
  | "organization"
  | "admin"
  | "activate"
  | "reset"
  | "session"
  | "health";

export interface PlatformModuleCard {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  icon: ModuleIconKey;
  accentHex: string;
  accentSoft: string;
  hasPortalRole?: boolean;
  ctaLabel: string;
  ctaPath: string;
  description: string;
  capabilities: string[];
}

export interface WorkflowStep {
  step: string;
  title: string;
  summary: string;
}

export const PLATFORM_MODULES: PlatformModuleCard[] = [
  {
    id: "student",
    title: "Student & Applicant Portal",
    subtitle: "University & Independent Seekers",
    badgeText: "Internship Seekers",
    icon: "student",
    accentHex: "#38bdf8",
    accentSoft: "rgba(56, 189, 248, 0.16)",
    hasPortalRole: true,
    ctaLabel: "Sign In to Student Portal",
    ctaPath: "/login",
    description:
      "A unified workspace for university-enrolled students using an invite code and independent applicants joining directly with email and password.",
    capabilities: [
      "Create an independent account or activate a university invite",
      "Manage bio, skills, and portfolio links in one profile",
      "Connect with a university supervisor when campus-enrolled",
    ],
  },
  {
    id: "university",
    title: "University Portal",
    subtitle: "Faculty Advisors & Coordinators",
    badgeText: "Academic Partners",
    icon: "university",
    accentHex: "#fbbf24",
    accentSoft: "rgba(251, 191, 36, 0.16)",
    hasPortalRole: true,
    ctaLabel: "Sign In to University Portal",
    ctaPath: "/login",
    description:
      "Built for university administrators and academic supervisors guiding student internship cohorts from verification through placement.",
    capabilities: [
      "Self-register campus & track verification status",
      "Manage departments, supervisors & export rosters",
      "Enroll eligible internship students smoothly",
    ],
  },
  {
    id: "organization",
    title: "Employer & Mentor Portal",
    subtitle: "Host Companies & Mentors",
    badgeText: "Host Organizations",
    icon: "organization",
    accentHex: "#34d399",
    accentSoft: "rgba(52, 211, 153, 0.16)",
    hasPortalRole: true,
    ctaLabel: "Sign In to Employer Portal",
    ctaPath: "/login",
    description:
      "A shared workspace for partner employers and workplace mentors hosting interns alongside university supervisors.",
    capabilities: [
      "Register company profile & verify organization",
      "Add workplace mentors with onboarding codes",
      "Unified access across host organization teams",
    ],
  },
  {
    id: "admin",
    title: "Platform Administration",
    subtitle: "Dedicated Governance Console",
    badgeText: "Administrators",
    icon: "admin",
    accentHex: "#a78bfa",
    accentSoft: "rgba(167, 139, 250, 0.16)",
    hasPortalRole: true,
    ctaLabel: "Open Admin Login",
    ctaPath: "/admin/login",
    description:
      "Separate administration portal with its own dedicated sign-in URL to verify universities and host organizations and govern platform accounts.",
    capabilities: [
      "Verify universities and host organizations",
      "Separate administrator sign-in workspace",
      "Manage account status with full accountability",
    ],
  },
  {
    id: "activate",
    title: "Activate Account",
    subtitle: "First-Time Invite Onboarding",
    badgeText: "New Members",
    icon: "activate",
    accentHex: "#fbbf24",
    accentSoft: "rgba(251, 191, 36, 0.16)",
    ctaLabel: "Activate Your Account",
    ctaPath: "/activate",
    description:
      "Turn your institutional invitation into an active account in under a minute using your email and 8-character activation code.",
    capabilities: [
      "Confirm registered email and invite code",
      "Choose your own private password",
      "Ready for immediate portal sign-in",
    ],
  },
  {
    id: "reset",
    title: "Password Recovery",
    subtitle: "Assisted Access Reset",
    badgeText: "Account Support",
    icon: "reset",
    accentHex: "#60a5fa",
    accentSoft: "rgba(96, 165, 250, 0.16)",
    ctaLabel: "Reset Password",
    ctaPath: "/reset-password",
    description:
      "Regain safe access to your internship workspace using a fresh recovery code provided by your platform administrator.",
    capabilities: [
      "Verified email and recovery code confirmation",
      "Protects your account by clearing prior sessions",
      "Quick return straight to portal sign-in",
    ],
  },
  {
    id: "session",
    title: "Member Sign-In",
    subtitle: "Role-Guided Portal Entry",
    badgeText: "Protected Access",
    icon: "session",
    accentHex: "#38bdf8",
    accentSoft: "rgba(56, 189, 248, 0.16)",
    ctaLabel: "Go to Sign In",
    ctaPath: "/login",
    description:
      "Sign in securely with your institutional email and password to arrive directly inside the portal built for your role.",
    capabilities: [
      "Automatic routing to Student, University, or Employer view",
      "Consistent sign-in protection across portals",
      "Clean single-click sign-out anytime",
    ],
  },
  {
    id: "health",
    title: "System Status",
    subtitle: "Live Service Availability",
    badgeText: "Service Monitor",
    icon: "health",
    accentHex: "#34d399",
    accentSoft: "rgba(52, 211, 153, 0.16)",
    ctaLabel: "Check System Status",
    ctaPath: "/status",
    description:
      "Public availability page letting students, advisors, and employers confirm the platform is online and connected before signing in.",
    capabilities: [
      "Real-time portal service status indicator",
      "Live database connection readiness check",
      "Instant refresh option anytime",
    ],
  },
];

export const PLATFORM_GUARANTEES = [
  "Simple invitation-code onboarding for students, advisors, and industry mentors",
  "Dedicated workspaces tailored to interns, universities, and host organizations",
  "Dependable account protection with administrator-assisted password recovery",
  "Live platform readiness status accessible anytime before signing in",
];

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: "01",
    title: "Receive Your Invitation",
    summary:
      "Your university or host organization administrator registers your institutional email and sends your private activation code.",
  },
  {
    step: "02",
    title: "Activate Your Account",
    summary:
      "Open Activate Account, confirm your email and invitation code, and choose a secure password for your workspace.",
  },
  {
    step: "03",
    title: "Enter Your Role Portal",
    summary:
      "Sign in once to open the workspace tailored specifically for students, faculty supervisors, employers, or administrators.",
  },
  {
    step: "04",
    title: "Stay Connected & Supported",
    summary:
      "Administrators keep member access organized and help with password recovery while service status remains transparent.",
  },
];
