import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/demo";

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/components/auth/login-form", () => ({ LoginForm: () => null }));

afterEach(() => vi.unstubAllEnvs());

describe("demo mode", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["1", false],
    ["false", false],
    ["true", true],
  ])("DEMO_MODE=%s gives %s", (value, expected) => {
    expect(isDemoMode({ DEMO_MODE: value })).toBe(expected);
  });

  it("lists one account per role, with distinct emails", () => {
    expect(DEMO_ACCOUNTS.map((a) => a.label)).toEqual(["admin", "teacher", "substitute", "parent", "student"]);
    expect(new Set(DEMO_ACCOUNTS.map((a) => a.email)).size).toBe(DEMO_ACCOUNTS.length);
  });

  async function formProps() {
    const { default: LoginPage } = await import("@/app/[locale]/login/page");
    const page = (await LoginPage({ params: Promise.resolve({ locale: "fr" }) })) as ReactElement<{
      children: ReactElement<{ demoAccounts?: unknown }>;
    }>;
    return page.props.children.props;
  }

  it("shows no account on the sign-in page by default", async () => {
    vi.stubEnv("DEMO_MODE", "");
    expect((await formProps()).demoAccounts).toBeUndefined();
  });

  it("shows the demo accounts on the sign-in page in demo mode", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    expect((await formProps()).demoAccounts).toEqual(DEMO_ACCOUNTS);
  });
});
