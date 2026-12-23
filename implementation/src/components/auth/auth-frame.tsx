import { GraduationCap } from "lucide-react";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** The frame of the pages outside the app: sign-in, forgotten password (053). */
export function AuthFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-blue-100 px-4 py-12">
      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher variant="outline" showLabel />
      </div>
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
            <GraduationCap className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-2xl">{title}</CardTitle>
            {subtitle && <CardDescription>{subtitle}</CardDescription>}
          </div>
        </CardHeader>
        {children}
      </Card>
    </div>
  );
}
