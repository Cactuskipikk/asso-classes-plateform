import { prisma } from "@/lib/prisma";

const select = { lateToleranceMinutes: true } as const;
const DEFAULTS = { lateToleranceMinutes: 10 };

export type CenterSettings = typeof DEFAULTS;

export async function getCenterSettings(): Promise<CenterSettings> {
  return (
    (await prisma.centerSettings.findUnique({ where: { id: 1 }, select })) ??
    DEFAULTS
  );
}

export function saveCenterSettings(data: CenterSettings) {
  return prisma.centerSettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...data },
    update: data,
    select,
  });
}
