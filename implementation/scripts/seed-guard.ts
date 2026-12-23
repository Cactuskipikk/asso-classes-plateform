const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Demo data contains accounts with public passwords, so it may only be written
 * to a database running on this machine.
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

  if (!LOCAL_HOSTS.includes(host)) {
    throw new Error(
      "Seed refused: DATABASE_URL does not point to a local database."
    );
  }
}
