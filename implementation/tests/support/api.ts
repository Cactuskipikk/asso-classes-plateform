import { NextRequest } from "next/server";
import { vi } from "vitest";
import { auth } from "@/lib/auth";

type SessionUser = { id: string; role: string };

/** Signs in for the next API calls. Each test file must mock "@/lib/auth". */
export function signInAs(user: SessionUser | null) {
  vi.mocked(auth as unknown as () => Promise<unknown>).mockResolvedValue(
    user ? { user: { id: user.id, role: user.role } } : null
  );
}

type Handler = (
  request: NextRequest,
  context: { params: Promise<never> }
) => Promise<Response>;

export async function call(
  handler: unknown,
  options: {
    method?: string;
    query?: Record<string, string>;
    params?: Record<string, string>;
    body?: unknown;
  } = {}
) {
  const url = new URL("http://localhost/api/test");
  for (const [key, value] of Object.entries(options.query ?? {})) {
    url.searchParams.set(key, value);
  }
  const request = new NextRequest(url, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const response = await (handler as Handler)(request, {
    params: Promise.resolve((options.params ?? {}) as never),
  });
  return { status: response.status, body: await response.json() };
}
