import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { notificationText } from "@/components/dashboard/notification-text";
import { NOTIFICATION_TYPES } from "@/lib/notification-types";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import ku from "../../messages/ku.json";
import tr from "../../messages/tr.json";

const LANGUAGES = { fr, en, tr, ar, ku };

describe("notification texts", () => {
  it("exist in every language for every type", () => {
    for (const [locale, messages] of Object.entries(LANGUAGES)) {
      const types = messages.notifications.types as Record<string, { title?: string; message?: string }>;
      for (const type of NOTIFICATION_TYPES) {
        expect(types[type]?.title, `${locale} ${type}`).toBeTruthy();
        expect(types[type]?.message, `${locale} ${type}`).toBeTruthy();
      }
    }
  });

  it("are written in the reader's language, from the stored values", () => {
    const t = createTranslator({ locale: "fr", messages: fr, namespace: "notifications" });
    const text = notificationText(
      {
        type: "DECISION_REVIEW_DUE",
        params: { date: "2026-09-12", description: "Ouvrir une classe le mercredi" },
        title: "",
        message: "",
      },
      t as never,
      "fr"
    );
    expect(text.title).not.toBe("");
    expect(text.message).toContain("Ouvrir une classe le mercredi");
    expect(text.message).toContain("12 septembre");
  });
});
