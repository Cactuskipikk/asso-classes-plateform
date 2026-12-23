import webpush from "web-push";
import { appUrl } from "@/lib/email/templates";

/**
 * Web Push (030): the browser's push service carries a message to an
 * installed site, even closed. The server signs with its VAPID keys.
 */
export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag: string };
export type PushResult = { ok: true } | { ok: false; gone: boolean; error: string };

/** Without keys nothing leaves: messages wait here, for the tests. */
export const testPushOutbox: Array<{ endpoint: string; payload: PushPayload }> = [];

export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || appUrl() };
}

export async function sendPush(target: PushTarget, payload: PushPayload): Promise<PushResult> {
  const config = pushConfig();
  if (!config) {
    testPushOutbox.push({ endpoint: target.endpoint, payload });
    testPushOutbox.splice(0, Math.max(testPushOutbox.length - 100, 0));
    return { ok: true };
  }
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(payload),
      {
        vapidDetails: config,
        // A notification more than a day late is no use.
        TTL: 24 * 3600,
        timeout: 10_000,
      }
    );
    return { ok: true };
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return {
      ok: false,
      // The device unsubscribed or the app was removed.
      gone: status === 404 || status === 410,
      error: status ? `HTTP ${status}` : String((error as Error).message ?? error).slice(0, 200),
    };
  }
}
