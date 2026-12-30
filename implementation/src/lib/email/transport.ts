import { isDemoMode } from "@/lib/demo";

/**
 * Sending an email (029). Brevo in production; in test mode (the default,
 * EMAIL_PROVIDER unset or "test") nothing leaves: messages go to `testOutbox`.
 * Demo mode forces test mode: the demo addresses belong to nobody.
 */
export type EmailMessage = {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
};

export type SendResult = { ok: true; id?: string } | { ok: false; error: string };

export function emailConfig() {
  const provider =
    process.env.EMAIL_PROVIDER === "brevo" && !isDemoMode() ? "brevo" : "test";
  return {
    provider,
    from: process.env.EMAIL_FROM ?? "",
    fromName: process.env.EMAIL_FROM_NAME || "École Mustafa",
    configured: provider === "test" || (!!process.env.BREVO_API_KEY && !!process.env.EMAIL_FROM),
  } as const;
}

/** What the test mode "sent", newest last. Kept in memory only. */
export const testOutbox: EmailMessage[] = [];

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const config = emailConfig();
  if (config.provider === "test") {
    testOutbox.push(message);
    if (testOutbox.length > 200) testOutbox.shift();
    return { ok: true };
  }
  if (!config.configured) return { ok: false, error: "not_configured" };
  try {
    const response = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY!,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: config.from, name: config.fromName },
        to: [{ email: message.to, ...(message.toName ? { name: message.toName } : {}) }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Brevo explains the refusal in a short JSON body; never the key.
      const body = await response.text().catch(() => "");
      return { ok: false, error: `brevo ${response.status} ${body.slice(0, 200)}` };
    }
    const body = (await response.json().catch(() => ({}))) as { messageId?: string };
    return { ok: true, id: body.messageId };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 200) : "network" };
  }
}
