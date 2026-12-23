import { format } from "date-fns";
import { centerDayOfWeek } from "@/lib/center-time";

export const COURSE_GOAL = 70;

export const DAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

/** Distinct colours, readable with white text; the collective teal is not among them. */
const DISCIPLINE_PALETTE = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#0ea5e9",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#64748b",
];

/** The same colour for a discipline everywhere, whatever its name (055). */
export function getDisciplineColor(name: string) {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return DISCIPLINE_PALETTE[hash % DISCIPLINE_PALETTE.length];
}

export function formatPerson(firstName: string, lastName: string) {
  return `${firstName} ${lastName}`;
}

export function formatDate(date: string | Date, pattern = "PP") {
  return format(new Date(date), pattern);
}

export function formatTime(time: string) {
  return time;
}

/** Where a student stands against the goal: 69 → 1 left, 70 or more → reached. */
export function courseGoalState(attended: number) {
  return {
    attended,
    remaining: Math.max(COURSE_GOAL - attended, 0),
    reached: attended >= COURSE_GOAL,
    percent: Math.min((attended / COURSE_GOAL) * 100, 100),
  };
}

/** A failed API call. `status` 0 means the server could not be reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    /** The error's details, such as the room that can be brought back. */
    readonly body?: Record<string, unknown>
  ) {
    super(code ?? `Request failed (${status})`);
  }
}

export type ApiEvent = {
  status: number;
  read: boolean;
  code?: string;
  /** The error's details, such as the course already holding a slot. */
  body?: Record<string, unknown>;
};

/**
 * Calls the API. Failures are announced to `ApiFeedback`, which shows a
 * translated message, and successful changes are confirmed the same way.
 * Screens that show their own messages use `quietFetch` instead.
 */
export async function apiFetch<T>(
  url: string,
  options?: RequestInit,
  quiet = false
): Promise<T> {
  const read = !options?.method || options.method === "GET";
  const announce = (
    name: string,
    status: number,
    code?: string,
    body?: Record<string, unknown>
  ) => {
    if (!quiet) {
      window.dispatchEvent(
        new CustomEvent<ApiEvent>(name, { detail: { status, read, code, body } })
      );
    }
  };

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...options?.headers },
    });
  } catch {
    announce("api-error", 0);
    throw new ApiError(0);
  }

  if (res.status === 401) {
    // The session has ended: back to the sign-in page, with an explanation.
    const locale = window.location.pathname.split("/")[1] || "fr";
    window.location.assign(`/${locale}/login?expired=1`);
    throw new ApiError(401);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const code = body.code ?? body.error;
    announce("api-error", res.status, code, body);
    throw new ApiError(res.status, code, body);
  }

  if (!read) announce("api-saved", res.status);
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function quietFetch<T>(url: string, options?: RequestInit) {
  return apiFetch<T>(url, options, true);
}

/** Confirms a change made with `quietFetch`, as `apiFetch` would. */
export function reportSaved(status = 200) {
  window.dispatchEvent(
    new CustomEvent<ApiEvent>("api-saved", { detail: { status, read: false } })
  );
}

/** Shows the usual message for a failure caught after `quietFetch`. */
export function reportApiError(error: unknown, read = false) {
  if (!(error instanceof ApiError) || error.status === 401) return;
  window.dispatchEvent(
    new CustomEvent<ApiEvent>("api-error", {
      detail: { status: error.status, read, code: error.code, body: error.body },
    })
  );
}

export function downloadFile(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function paginate<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function getTodayDayOfWeek() {
  return centerDayOfWeek(new Date());
}

export function isToday(date: string | Date) {
  const d = new Date(date);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
}

export function getWeekStart(date = new Date()) {
  const d = new Date(date);
  // Weeks run from Monday to Sunday.
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getWeekEnd(date = new Date()) {
  const start = getWeekStart(date);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}
