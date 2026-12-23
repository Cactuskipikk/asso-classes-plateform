"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiError, quietFetch } from "@/lib/dashboard-helpers";

export type ChildProfile = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  gender: string | null;
  birthDate: string | null;
};

const empty = { firstName: "", lastName: "", email: "", password: "", gender: "", birthDate: "" };

/**
 * A parent adds a child (sent for approval) or corrects a child's personal
 * details. The class stays with the office.
 */
export function ChildFormDialog({
  child,
  open,
  onOpenChange,
  onSaved,
}: {
  child?: ChildProfile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("parent");
  const tAuth = useTranslations("auth");
  const tStudents = useTranslations("students");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [shownFor, setShownFor] = useState<string | null>(null);

  // Fill the form each time the dialog opens.
  const key = open ? (child?.id ?? "new") : null;
  if (key !== shownFor) {
    setShownFor(key);
    setError("");
    setForm(
      child
        ? {
            firstName: child.firstName,
            lastName: child.lastName,
            email: child.email,
            password: "",
            gender: child.gender ?? "",
            birthDate: child.birthDate?.slice(0, 10) ?? "",
          }
        : empty
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.gender) {
      setError(`${tStudents("gender")}: ${tAuth("fieldRequired")}`);
      return;
    }
    setSaving(true);
    setError("");
    const { password, ...rest } = form;
    try {
      await quietFetch(child ? `/api/students/${child.id}` : "/api/students", {
        method: child ? "PUT" : "POST",
        body: JSON.stringify(password ? form : rest),
      });
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(
        status === 400 && String((err as ApiError).code).includes("email")
          ? tAuth("emailTaken", { emails: form.email })
          : status === 0
            ? tErrors("offline")
            : tErrors("saveFailed")
      );
    } finally {
      setSaving(false);
    }
  }

  const field = (name: keyof typeof form) => ({
    id: `child-${name}`,
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: e.target.value }),
    disabled: saving,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{child ? t("editChild") : t("addChild")}</DialogTitle>
          <DialogDescription>{child ? t("editChildHint") : t("addChildHint")}</DialogDescription>
        </DialogHeader>
        <form id="child-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="child-firstName">{tAuth("firstName")}</Label>
            <Input required {...field("firstName")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="child-lastName">{tAuth("lastName")}</Label>
            <Input required {...field("lastName")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="child-email">{tAuth("email")}</Label>
            <Input type="email" required {...field("email")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="child-password">
              {child ? t("newPassword") : tAuth("password")}
            </Label>
            <PasswordInput
              id="child-password"
              required={!child}
              value={form.password}
              onChange={(password) => setForm({ ...form, password })}
              disabled={saving}
              autoComplete="new-password"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="child-gender">{tStudents("gender")}</Label>
            <Select
              value={form.gender}
              onValueChange={(gender) => setForm({ ...form, gender })}
              disabled={saving}
            >
              <SelectTrigger id="child-gender">
                <SelectValue placeholder={tStudents("gender")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="M">{tStudents("male")}</SelectItem>
                <SelectItem value="F">{tStudents("female")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="child-birthDate">{tStudents("birthDate")}</Label>
            <Input type="date" required {...field("birthDate")} />
          </div>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon("cancel")}
          </Button>
          <Button type="submit" form="child-form" disabled={saving}>
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {child ? tCommon("save") : t("sendRequest")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
