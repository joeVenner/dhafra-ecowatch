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
