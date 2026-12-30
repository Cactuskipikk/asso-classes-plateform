import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as emailRoute from "@/app/api/email/route";
import * as emailTest from "@/app/api/email/test/route";
import { deliverPendingEmails, EMAIL_MAX_ATTEMPTS } from "@/lib/email/deliver";
import { testOutbox } from "@/lib/email/transport";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

const cancelled = (key = "cancel:1") =>
  notify([school.a.parent.id], {
    type: "COURSE_CANCELLED",
    params: { className: "Arabe 1", date: "2026-12-23", time: "10:00", reason: "" },
    link: "/dashboard",
    key,
  });
const statusOf = async () =>
  prisma.notification.findFirstOrThrow({ where: { userId: school.a.parent.id } });

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  testOutbox.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("notification emails (029)", () => {
  it("leave at once, in the reader's language, with a text version", async () => {
    await prisma.user.update({ where: { id: school.a.parent.id }, data: { locale: "ar" } });
    await cancelled();
    expect(testOutbox).toHaveLength(1);
    const [email] = testOutbox;
    expect(email.to).toBe(school.a.parent.email);
    expect(email.subject).toContain("إلغاء");
    expect(email.html).toContain('dir="rtl"');
    expect(email.text).toContain("Arabe 1");
    expect(email.html).toContain("http://localhost:3000/ar/dashboard");
    expect(await statusOf()).toMatchObject({ emailStatus: "SENT", emailAttempts: 1 });
  });

  it("keep personal details in the app for sensitive notices", async () => {
    await notify([school.a.parent.id], {
      type: "ABSENCE_ALERT",
      params: { name: "Yusuf" },
      key: "absence:1",
    });
    const [email] = testOutbox;
    expect(email.subject).toContain("Absences répétées");
    expect(email.text).not.toContain("Yusuf");
    expect(email.text).toContain("Ouvrez l'application pour voir le détail.");
  });

  it("are not sent to those who turned them off, nor to erased people", async () => {
    await prisma.user.update({ where: { id: school.a.parent.id }, data: { notifyEmail: false } });
    await cancelled();
    expect(testOutbox).toHaveLength(0);
    expect((await statusOf()).emailStatus).toBeNull();

    await prisma.user.update({
      where: { id: school.b.parent.id },
      data: { email: `erased-${school.b.parent.id}@erased.invalid` },
    });
    await notify([school.b.parent.id], { type: "ABSENCE_ALERT", params: { name: "X" }, key: "absence:2" });
    expect(testOutbox).toHaveLength(0);
    const erased = await prisma.notification.findFirstOrThrow({ where: { userId: school.b.parent.id } });
    expect(erased.emailStatus).toBe("SKIPPED");
  });
});

describe("a provider outage", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_PROVIDER", "brevo");
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test");
    vi.stubEnv("EMAIL_FROM", "ecole@example.test");
  });

  it("calls Brevo with the sender and the recipient", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messageId: "m1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    await cancelled();
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers["api-key"]).toBe("xkeysib-test");
    const body = JSON.parse(init.body);
    expect(body.sender.email).toBe("ecole@example.test");
    expect(body.to[0].email).toBe(school.a.parent.email);
    expect(body.htmlContent).toContain("Arabe 1");
    expect((await statusOf()).emailStatus).toBe("SENT");
  });

  it("never calls Brevo in demo mode", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await cancelled();
    expect(fetch).not.toHaveBeenCalled();
    expect(testOutbox.some((m) => m.to === school.a.parent.email)).toBe(true);
  });

  it("is recorded, then the email is tried again until it goes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{\"message\":\"down\"}", { status: 503 })));
    await cancelled();
    const failed = await statusOf();
    expect(failed).toMatchObject({ emailStatus: "PENDING", emailAttempts: 1 });
    expect(failed.emailError).toContain("503");

    // Not again within 10 minutes.
    const soon = new Date(Date.now() + 5 * 60 * 1000);
    expect(await deliverPendingEmails({ now: soon })).toMatchObject({ sent: 0, failed: 0 });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 201 })));
    const later = new Date(Date.now() + 15 * 60 * 1000);
    expect(await deliverPendingEmails({ now: later })).toMatchObject({ sent: 1 });
    expect(await statusOf()).toMatchObject({ emailStatus: "SENT", emailAttempts: 2, emailError: null });
  });

  it("gives up after 5 tries, and does not send stale emails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await cancelled();
    for (let i = 1; i < EMAIL_MAX_ATTEMPTS; i += 1) {
      await deliverPendingEmails({ now: new Date(Date.now() + i * 20 * 60 * 1000) });
    }
    expect(await statusOf()).toMatchObject({ emailStatus: "FAILED", emailAttempts: 5, emailError: "network down" });

    await cancelled("cancel:2");
    const inThreeDays = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    expect(await deliverPendingEmails({ now: inThreeDays })).toMatchObject({ expired: 1 });
  });
});

describe("the settings card", () => {
  it("is the office's, and sends a test email to the one asking", async () => {
    signInAs(school.a.parent);
    expect((await call(emailRoute.GET)).status).toBe(403);
    expect((await call(emailTest.POST, { method: "POST" })).status).toBe(403);

    signInAs(school.admin);
    await cancelled();
    expect((await call(emailRoute.GET)).body).toMatchObject({ provider: "test", configured: true, sent: 1 });
    const sent = await call(emailTest.POST, { method: "POST" });
    expect(sent.body).toMatchObject({ ok: true, to: school.admin.email, provider: "test" });
    expect(testOutbox.at(-1)!.subject).toContain("Email de test");
  });

  it("tells when Brevo refuses", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "brevo");
    signInAs(school.admin);
    const refused = await call(emailTest.POST, { method: "POST" });
    expect(refused.status).toBe(502);
    expect(refused.body.error).toBe("not_configured");
  });
});
