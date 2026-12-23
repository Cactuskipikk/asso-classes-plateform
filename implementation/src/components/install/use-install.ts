"use client";

import { useEffect, useState } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

declare global {
  interface Window {
    __installPrompt?: InstallPrompt | null;
  }
}

/** Registers the service worker and keeps Android's install prompt for later (051). */
export function registerInstall() {
  if (typeof window === "undefined") return;
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Without it the site still works; only installation and push are lost.
    });
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    window.__installPrompt = event as InstallPrompt;
    window.dispatchEvent(new Event("install-available"));
  });
}

export type Platform = "ios" | "android" | "other";

/** Where the reader is, and whether the app is already installed. */
export function useInstall() {
  const [state, setState] = useState<{
    installed: boolean;
    platform: Platform;
    canPrompt: boolean;
    phone: boolean;
  } | null>(null);

  useEffect(() => {
    const read = () => {
      const ua = navigator.userAgent;
      const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      setState({
        installed:
          window.matchMedia("(display-mode: standalone)").matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone === true,
        platform: ios ? "ios" : /Android/.test(ua) ? "android" : "other",
        canPrompt: !!window.__installPrompt,
        phone: window.matchMedia("(pointer: coarse)").matches,
      });
    };
    read();
    window.addEventListener("install-available", read);
    window.addEventListener("appinstalled", read);
    return () => {
      window.removeEventListener("install-available", read);
      window.removeEventListener("appinstalled", read);
    };
  }, []);

  async function prompt() {
    const event = window.__installPrompt;
    if (!event) return false;
    await event.prompt();
    const { outcome } = await event.userChoice;
    window.__installPrompt = null;
    return outcome === "accepted";
  }

  return { state, prompt };
}
