import "server-only";

/**
 * Consistent JSON errors for API routes. Messages are short codes the UI maps to
 * translated text; internal details are logged on the server, never returned.
 */

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "invalid_request"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "ai_unavailable"
  | "retake_photo"
  | "server_error";

const STATUS: Readonly<Record<ApiErrorCode, number>> = {
  unauthorized: 401,
  forbidden: 403,
  invalid_request: 400,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  ai_unavailable: 503,
  retake_photo: 422,
  server_error: 500,
};

export function apiError(code: ApiErrorCode, detail?: string): Response {
  return Response.json({ error: code, ...(detail ? { detail } : {}) }, { status: STATUS[code] });
}

/** Logs an unexpected error with context and returns a generic 500. */
export function serverError(context: string, error: unknown): Response {
  console.error(`[api] ${context}`, error);
  return apiError("server_error");
}

export type BodyResult<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly response: Response };

/**
 * Reads a small JSON body: refuses a missing or oversized Content-Length before reading,
 * then validates the shape. Error details are short codes, never echoed input.
 */
export async function readJsonBody<T>(request: Request, schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }, maxBytes: number): Promise<BodyResult<T>> {
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > maxBytes) {
    return { ok: false, response: apiError("invalid_request", "body_size") };
  }
  // The header can lie (or be absent with chunked bodies): check what was actually read too.
  const text = await request.text().catch(() => "");
  if (new TextEncoder().encode(text).length > maxBytes) {
    return { ok: false, response: apiError("invalid_request", "body_size") };
  }
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, response: apiError("invalid_request", "invalid_body") };
  }
  return { ok: true, data: parsed.data };
}
