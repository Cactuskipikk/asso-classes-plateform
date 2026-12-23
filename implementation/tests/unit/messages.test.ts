import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import ku from "../../messages/ku.json";
import tr from "../../messages/tr.json";

/** Every text, by its full key: "payments.outstanding", "privacy.rights.items[1]". */
function keys(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => keys(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => keys(v, path ? `${path}.${k}` : k));
  }
  return [path];
}

describe("the five languages", () => {
  const reference = keys(fr).sort();

  it.each(Object.entries({ en, tr, ar, ku }))("%s has every French text and no other", (_, messages) => {
    const own = keys(messages).sort();
    expect(reference.filter((k) => !own.includes(k)), "missing").toEqual([]);
    expect(own.filter((k) => !reference.includes(k)), "unknown").toEqual([]);
  });

  it.each(Object.entries({ fr, en, tr, ar, ku }))("%s has no empty text", (_, messages) => {
    const empty: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === "string") {
        if (!value.trim()) empty.push(path);
      } else if (value && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
      }
    };
    walk(messages, "");
    expect(empty).toEqual([]);
  });
});
