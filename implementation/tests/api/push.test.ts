import { beforeEach, describe, expect, it, vi } from "vitest";
import * as push from "@/app/api/push/route";
import * as devices from "@/app/api/push/devices/route";
import * as pushTest from "@/app/api/push/test/route";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { PUSH_MAX_FAILURES } from "@/lib/push/deliver";
import { testPushOutbox } from "@/lib/push/transport";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendPush = vi.hoisted(() => vi.fn());
vi.mock("@/lib/push/transport", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/push/transport")>();
  sendPush.mockImplementation(actual.sendPush);
  return { ...actual, sendPush };
});

let school: School;
const ENDPOINT = "https://push.example.test/parent-phone";

const subscribe = (endpoint = ENDPOINT) =>
  call(devices.POST, { body: { endpoint, keys: { p256dh: "BKey", auth: "Auth" }, label: "Android" } });
const cancelled = (key: string) =>
  notify([school.a.parent.id], {
    type: "COURSE_CANCELLED",
    params: { className: "Arabe 1", date: "2026-12-26", time: "09:00", reason: "" },
    link: "/dashboard/attendance",
    key,
  });
const statusOf = async (key: string) =>
  (await prisma.notification.findFirstOrThrow({ where: { dedupeKey: key } })).pushStatus;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  testPushOutbox.length = 0;
  sendPush.mockClear();
});

describe("push devices (030)", () => {
  it("are registered by their reader, over https only, one browser for one person", async () => {
    signInAs(school.a.parent);
    expect((await call(push.GET)).body).toEqual({ publicKey: null, devices: [] });
    expect((await subscribe("http://push.example.test/x")).status).toBe(400);
    expect((await subscribe()).status).toBe(201);
    expect((await call(push.GET)).body.devices).toEqual([
      expect.objectContaining({ endpoint: ENDPOINT, label: "Android" }),
    ]);

    // The same phone, then used by someone else: it follows them.
    signInAs(school.a.teacher);
    await subscribe();
    expect(await prisma.pushDevice.findMany({ select: { userId: true } })).toEqual([{ userId: school.a.teacher.id }]);

    signInAs(school.a.parent);
    expect((await call(devices.DELETE, { method: "DELETE", body: { endpoint: ENDPOINT } })).body).toEqual({ removed: 0 });
    signInAs(school.a.teacher);
    expect((await call(devices.DELETE, { method: "DELETE", body: { endpoint: ENDPOINT } })).body).toEqual({ removed: 1 });
  });

  it("receive each new notification, with no personal detail on the lock screen", async () => {
    signInAs(school.a.parent);
    await subscribe();
    await prisma.user.update({ where: { id: school.a.parent.id }, data: { locale: "tr" } });

    await cancelled("cancel:1");
    await notify([school.a.parent.id], { type: "ABSENCE_ALERT", params: { name: "Yusuf" }, key: "absence:1" });
    expect(testPushOutbox.map((m) => m.payload)).toEqual([
      expect.objectContaining({ title: "Ders iptal edildi", url: "/tr/dashboard/attendance" }),
      { title: "Okuldan yeni mesaj", body: "Okumak için uygulamayı açın.", url: "/tr/dashboard/notifications", tag: expect.any(String) },
    ]);
    expect(JSON.stringify(testPushOutbox)).not.toContain("Yusuf");
    expect(await statusOf("cancel:1")).toBe("SENT");

    // Sent once: the same notification again sends nothing.
    await cancelled("cancel:1");
    expect(testPushOutbox).toHaveLength(2);
  });

  it("stop when the setting is off, and wait for no device", async () => {
    await cancelled("cancel:none");
    expect(await statusOf("cancel:none")).toBe("SKIPPED");

    signInAs(school.a.parent);
    await subscribe();
    await prisma.user.update({ where: { id: school.a.parent.id }, data: { notifyPush: false } });
    await cancelled("cancel:off");
    expect(await statusOf("cancel:off")).toBeNull();
    expect(testPushOutbox).toHaveLength(0);
  });

  it("are removed when the push service says they are gone, or after repeated failures", async () => {
    signInAs(school.a.parent);
    await subscribe();
    sendPush.mockResolvedValueOnce({ ok: false, gone: true, error: "HTTP 410" });
    await cancelled("cancel:gone");
    expect(await statusOf("cancel:gone")).toBe("FAILED");
    expect(await prisma.pushDevice.count()).toBe(0);

    await subscribe();
    for (let i = 1; i <= PUSH_MAX_FAILURES; i++) {
      sendPush.mockResolvedValueOnce({ ok: false, gone: false, error: "HTTP 500" });
      await cancelled(`cancel:fail:${i}`);
      expect(await prisma.pushDevice.count()).toBe(i < PUSH_MAX_FAILURES ? 1 : 0);
    }
  });

  it("can be tried with a test notification", async () => {
    signInAs(school.a.parent);
    await subscribe();
    expect((await call(pushTest.POST, { method: "POST" })).body).toEqual({ sent: 1, devices: 1 });
    expect(testPushOutbox[0].payload).toMatchObject({ title: "Notifications activées", url: "/fr/dashboard/settings" });
  });
});
