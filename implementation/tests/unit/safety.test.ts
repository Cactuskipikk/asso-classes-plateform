import { afterEach, describe, expect, it, vi } from "vitest";
import { assertSeedAllowed } from "../../scripts/seed-guard";
import { getTestDatabaseUrl } from "../support/test-database";

afterEach(() => vi.unstubAllEnvs());

describe("demo data guard", () => {
  const local = "postgresql://u:p@localhost:5432/asso";

  it("accepts a local database", () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: local })).not.toThrow();
  });

  const remote = "postgresql://u:p@demo.example.com/asso";

  it("accepts a remote demo database named exactly", () => {
    expect(() =>
      assertSeedAllowed({ DATABASE_URL: remote, DEMO_MODE: "true", SEED_DEMO_HOST: "demo.example.com" })
    ).not.toThrow();
  });

  it.each([
    { DATABASE_URL: "postgresql://u:p@db.example.com/asso" },
    { DATABASE_URL: local, NODE_ENV: "production" },
    { DATABASE_URL: local, VERCEL: "1" },
    {},
    // Demo mode alone, or a host that is not the one in the address.
    { DATABASE_URL: remote, DEMO_MODE: "true" },
    { DATABASE_URL: remote, DEMO_MODE: "true", SEED_DEMO_HOST: "prod.example.com" },
    { DATABASE_URL: remote, SEED_DEMO_HOST: "demo.example.com" },
    { DATABASE_URL: remote, DEMO_MODE: "true", SEED_DEMO_HOST: "demo.example.com", VERCEL: "1" },
    { DATABASE_URL: "not a url", DEMO_MODE: "true", SEED_DEMO_HOST: "" },
  ])("refuses %o", (env) => {
    expect(() => assertSeedAllowed(env)).toThrow("Seed refused");
  });
});

describe("test database guard", () => {
  it.each([
    "postgresql://u:p@db.example.com/asso_test",
    "postgresql://u:p@localhost:5432/asso",
  ])("refuses %s", (url) => {
    vi.stubEnv("TEST_DATABASE_URL", url);
    expect(() => getTestDatabaseUrl()).toThrow("Tests refused");
  });
});
