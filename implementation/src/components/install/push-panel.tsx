"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BellRing, Loader2 } from "lucide-react";
import { Link } from "@/i18n/routing";
import { useInstall } from "@/components/install/use-install";
import { Button } from "@/components/ui/button";
import { quietFetch } from "@/lib/dashboard-helpers";

type Device = { id: string; endpoint: string; label: string | null };
type State =
  | "loading"
  | "unconfigured"
  | "unsupported"
  | "install-first"
  | "blocked"
  | "off"
  | "on";

/** The VAPID key as the browser wants it. */
function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

/**
 * Push notifications on this phone or computer (030). Permission is asked
 * only when the reader taps the button, after the explanation.
 */
export function PushPanel({ wanted }: { wanted: boolean }) {
  const t = useTranslations("push");
  const { state: install } = useInstall();
  const [state, setState] = useState<State>("loading");
  const [publicKey, setPublicKey] = useState("");
  const [others, setOthers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const read = useCallback(async () => {
    const { publicKey, devices } = await quietFetch<{ publicKey: string | null; devices: Device[] }>("/api/push");
    if (!publicKey) return setState("unconfigured");
    setPublicKey(publicKey);
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported) {
      // iPhone receives notifications only once the app is installed.
      return setState(install?.platform === "ios" && !install.installed ? "install-first" : "unsupported");
    }
    const subscription = await (await registration()).pushManager.getSubscription();
    const here = devices.some((d) => d.endpoint === subscription?.endpoint);
    setOthers(devices.filter((d) => d.endpoint !== subscription?.endpoint).length);
    if (here) return setState("on");
    setState(Notification.permission === "denied" ? "blocked" : "off");
  }, [install]);

  useEffect(() => {
    if (!install) return;
    read().catch(() => setState("unsupported"));
  }, [install, read]);

  async function act(action: () => Promise<string | null>) {
    setBusy(true);
    setMessage(null);
    try {
      const done = await action();
      if (done) setMessage({ error: false, text: done });
      await read();
    } catch {
      setMessage({ error: true, text: t("failed") });
    } finally {
      setBusy(false);
    }
  }

  const enable = () =>
    act(async () => {
      if ((await Notification.requestPermission()) !== "granted") {
        setState("blocked");
        return null;
      }
      const reg = await registration();
      const subscription =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const { endpoint, keys } = subscription.toJSON();
      const label = { ios: "iPhone", android: "Android", other: undefined }[install?.platform ?? "other"];
      await quietFetch("/api/push/devices", { method: "POST", body: JSON.stringify({ endpoint, keys, label }) });
      return null;
    });

  const disable = () =>
    act(async () => {
      const subscription = await (await registration()).pushManager.getSubscription();
      if (subscription) {
        await quietFetch("/api/push/devices", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      return null;
    });

  const test = () =>
    act(async () => {
      await quietFetch("/api/push/test", { method: "POST" });
      return t("testSent");
    });

  if (state === "loading" || state === "unconfigured") return null;

  return (
    <div className="space-y-2 rounded-md border p-3 text-sm" data-testid="push-panel">
      <p className="flex items-center gap-2 font-medium">
        <BellRing className="h-4 w-4" aria-hidden />
        {state === "on" ? t("enabled") : t("explain")}
      </p>
      {!wanted && <p className="text-amber-700">{t("switchedOff")}</p>}
      {state === "unsupported" && <p className="text-muted-foreground">{t("unsupported")}</p>}
      {state === "install-first" && (
        <p className="text-muted-foreground">
          {t("iosInstallFirst")}{" "}
          <Link href="/dashboard/settings#installer" className="text-primary underline">
            {t("howToInstall")}
          </Link>
        </p>
      )}
      {state === "blocked" && <p className="text-destructive">{t("blocked")}</p>}
      {others > 0 && <p className="text-muted-foreground">{t("otherDevices", { count: others })}</p>}
      <div className="flex flex-wrap gap-2">
        {(state === "off" || state === "blocked") && (
          <Button type="button" size="sm" onClick={enable} disabled={busy}>
            {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("enable")}
          </Button>
        )}
        {state === "on" && (
          <>
            <Button type="button" size="sm" variant="outline" onClick={test} disabled={busy}>
              {t("sendTest")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={disable} disabled={busy}>
              {t("disable")}
            </Button>
          </>
        )}
      </div>
      {message && (
        <p role={message.error ? "alert" : "status"} className={message.error ? "text-destructive" : "text-emerald-700"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
