/** Error from the JSON API: `message` is the error code, `detail` the optional server message (e.g. SLOT_UNAVAILABLE). */
export class ApiError extends Error {
  constructor(code: string, readonly detail?: string) { super(code); }
}

export async function api<T = unknown>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? "INTERNAL", (data as { message?: string }).message);
  return data as T;
}
