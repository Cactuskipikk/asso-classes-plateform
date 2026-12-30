/**
 * Demo mode (DEMO_MODE=true): the database holds the demo data written by
 * prisma/seed.ts, and the sign-in page lists these accounts. Never turn it on
 * for a site with real families: the passwords below are public.
 */
export function isDemoMode(env: Record<string, string | undefined> = process.env) {
  return env.DEMO_MODE === "true";
}

export type DemoAccount = {
  /** Key of the label under auth.demoRoles. */
  label: "admin" | "teacher" | "substitute" | "parent" | "student";
  email: string;
  password: string;
};

/** The accounts created by prisma/seed.ts, one per role. */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { label: "admin", email: "admin@mustafa.edu", password: "Admin123!" },
  { label: "teacher", email: "teacher1@mustafa.edu", password: "Teacher123!" },
  { label: "substitute", email: "teacher2@mustafa.edu", password: "Teacher123!" },
  { label: "parent", email: "parent@mustafa.edu", password: "Parent123!" },
  { label: "student", email: "student1@mustafa.edu", password: "Student123!" },
];

export function demoAccount(label: DemoAccount["label"]) {
  const account = DEMO_ACCOUNTS.find((a) => a.label === label);
  if (!account) throw new Error(`Unknown demo account: ${label}`);
  return account;
}
