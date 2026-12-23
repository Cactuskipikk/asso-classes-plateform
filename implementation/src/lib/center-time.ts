/**
 * Course times are wall-clock times at the centre. Servers usually run in UTC
 * and phones may be set to any zone, so every "which day" and "how late"
 * question goes through this file. Safe to import on the client.
 */
export const CENTER_TIME_ZONE =
  process.env.NEXT_PUBLIC_CENTER_TIMEZONE || "Europe/Paris";

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CENTER_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function centerParts(date: Date) {
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value])
  );
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/** Calendar day at the centre, as "yyyy-MM-dd". */
export function centerDateKey(date: Date): string {
  return centerParts(date).dateKey;
}

/** Time of day at the centre, as "HH:mm". */
export function centerTime(date: Date): string {
  return centerParts(date).time;
}

/** Day of the week at the centre, from 0 (Sunday) to 6 (Saturday). */
export function centerDayOfWeek(date: Date): number {
  return new Date(`${centerDateKey(date)}T00:00:00Z`).getUTCDay();
}

/** The instant when clocks at the centre show this day and time. */
export function centerDateTime(dateKey: string, time: string): Date {
  const wanted = Date.parse(`${dateKey}T${time}:00Z`);
  let instant = wanted;
  // The second pass corrects days when the clocks change.
  for (let i = 0; i < 2; i++) {
    const shown = centerParts(new Date(instant));
    instant += wanted - Date.parse(`${shown.dateKey}T${shown.time}:00Z`);
  }
  return new Date(instant);
}

/** The next `count` days, from today included, that fall on this day of the week. */
/** The day `days` after (or before) a "yyyy-MM-dd" day. */
export function shiftDay(dayKey: string, days: number) {
  return new Date(Date.parse(`${dayKey}T00:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}

/** Monday and Sunday of the week of a day, at the centre. */
export function weekOf(dayKey: string) {
  const fromMonday = (new Date(`${dayKey}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = shiftDay(dayKey, -fromMonday);
  return { monday, sunday: shiftDay(monday, 6) };
}

export function nextDateKeys(dayOfWeek: number, count: number, from = new Date()) {
  const today = Date.parse(`${centerDateKey(from)}T00:00:00Z`);
  const offset = (dayOfWeek - new Date(today).getUTCDay() + 7) % 7;
  return Array.from({ length: count }, (_, i) =>
    new Date(today + (offset + 7 * i) * 86400000).toISOString().slice(0, 10)
  );
}

/** Age in full years. Birth dates are stored as midnight UTC. */
export function ageOn(birthDate: string, date: Date): number {
  const born = birthDate.slice(0, 10);
  const today = centerDateKey(date);
  const years = Number(today.slice(0, 4)) - Number(born.slice(0, 4));
  return today.slice(5) < born.slice(5) ? years - 1 : years;
}

/**
 * Minutes since the start of the course, or 0 within the tolerance: with 10
 * minutes, an arrival at +10 is on time and one at +11 is 11 minutes late.
 */
export function calculateLateMinutes(
  sessionDate: Date,
  startTime: string,
  arrivalTime: Date,
  toleranceMinutes: number
): number {
  const start = centerDateTime(centerDateKey(sessionDate), startTime);
  const minutes = Math.floor((arrivalTime.getTime() - start.getTime()) / 60000);
  return minutes > toleranceMinutes ? minutes : 0;
}
