"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Archive } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/dashboard-helpers";

type Year = { id: string; name: string; active: boolean; closedAt: string | null };

/** `schoolYearId=` for the API; empty means the active year. */
export function yearQuery(yearId: string) {
  return yearId ? `schoolYearId=${encodeURIComponent(yearId)}` : "";
}

/**
 * Lets the office look at a past school year. Only administrators see it:
 * everyone else always sees the active year.
 */
export function YearPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (yearId: string) => void;
}) {
  const t = useTranslations("schoolYear");
  const { data } = useSession();
  const isAdmin = data?.user?.role === "ADMIN";
  const [years, setYears] = useState<Year[]>([]);

  useEffect(() => {
    if (isAdmin) apiFetch<Year[]>("/api/school-years").then(setYears);
  }, [isAdmin]);

  if (!isAdmin || years.length < 2) return null;
  const active = years.find((y) => y.active);
  const selected = years.find((y) => y.id === value) ?? active;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Label htmlFor="viewed-year" className="shrink-0">
          {t("viewedYear")}
        </Label>
        <Select
          value={selected?.id ?? ""}
          onValueChange={(id) => onChange(id === active?.id ? "" : id)}
        >
          <SelectTrigger id="viewed-year" className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((y) => (
              <SelectItem key={y.id} value={y.id}>
                {y.name}
                {y.active ? ` (${t("current")})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {selected?.closedAt && (
        <p
          role="note"
          className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          <Archive className="h-4 w-4 shrink-0" />
          {t("archivedBanner", { name: selected.name })}
        </p>
      )}
    </div>
  );
}
