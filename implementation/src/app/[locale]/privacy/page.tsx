import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { association, ASSOCIATION_KEYS as DETAILS } from "@/lib/association";
import { PRIVACY_POLICY_VERSION } from "@/lib/validations";
import { intlLocale } from "@/components/dashboard/use-dates";

type Props = { params: Promise<{ locale: string }> };

const SECTIONS = [
  "data",
  "purposes",
  "basis",
  "access",
  "retention",
  "rights",
  "security",
] as const;

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("privacy");
  const incomplete = DETAILS.some((key) => !association[key]);

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-8 leading-relaxed">
      <div className="flex justify-end">
        <LanguageSwitcher variant="outline" showLabel />
      </div>

      <header className="space-y-3">
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("updated", {
            date: new Date(PRIVACY_POLICY_VERSION).toLocaleDateString(
              // The Kurdish texts are in Sorani, "ku" would give Kurmanji dates.
              intlLocale(locale),
              { dateStyle: "long", timeZone: "UTC" }
            ),
          })}
        </p>
        {incomplete && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            {t("incomplete")}
          </p>
        )}
        <p>{t("intro")}</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("who")}</h2>
        <dl className="space-y-2">
          {DETAILS.map((key) => (
            <div key={key} className="flex flex-wrap gap-x-2">
              <dt className="font-medium">{t(`details.${key}`)}</dt>
              <dd>
                {association[key] ?? (
                  <mark className="rounded bg-amber-100 px-1 text-amber-900">
                    {t("missing")}
                  </mark>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {SECTIONS.map((key) => (
        <section key={key} className="space-y-3">
          <h2 className="text-xl font-semibold">{t(`${key}.title`)}</h2>
          <ul className="list-disc space-y-2 ps-5">
            {(t.raw(`${key}.items`) as string[]).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
