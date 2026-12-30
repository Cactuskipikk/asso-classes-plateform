const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Demo data contains accounts with public passwords, so it may only be written
 * to a database running on this machine, or to a remote demo database when
 * both DEMO_MODE=true and SEED_DEMO_HOST names that database's host exactly:
 * a production address pasted by mistake is then still refused.
 */
export function assertSeedAllowed(env: Record<string, string | undefined>) {
  if (env.NODE_ENV === "production" || env.VERCEL) {
    throw new Error("Seed refused: demo data must never reach production.");
  }

  let host = "";
  try {
    host = new URL(env.DATABASE_URL ?? "").hostname;
  } catch {
    // Handled below: an unreadable URL is not a local one.
  }

  if (LOCAL_HOSTS.includes(host)) return;

  if (env.DEMO_MODE === "true" && host !== "" && env.SEED_DEMO_HOST === host) return;

  throw new Error(
    "Seed refused: DATABASE_URL does not point to a local database. " +
      "For a demo database, set DEMO_MODE=true and SEED_DEMO_HOST to its host."
  );
}
