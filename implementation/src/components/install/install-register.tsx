"use client";

import { useEffect } from "react";
import { registerInstall } from "@/components/install/use-install";

/** Once per page load: service worker and install prompt (051). */
export function InstallRegister() {
  useEffect(() => {
    registerInstall();
  }, []);
  return null;
}
