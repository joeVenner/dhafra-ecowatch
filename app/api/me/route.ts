import { unstable_rethrow } from "next/navigation";
import { requireCaller } from "@/lib/server/auth";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/** GET /api/me: the caller's own role, nickname, points and account email. Never another user's. */
export async function GET(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const { data, error } = await getAdminClient()
      .from("profiles")
      .select("role, nickname, points")
      .eq("id", caller.userId)
      .maybeSingle();
    if (error) {
      return serverError("GET /api/me profile", error);
    }
    if (!data) {
      return apiError("unauthorized");
    }
    return Response.json({
      role: data.role,
      nickname: data.nickname,
      points: data.points,
      email: caller.email,
      isAnonymous: caller.isAnonymous,
    });
  } catch (error) {
    // Let Next.js's prerender bail-out (from reading request headers) through untouched.
    unstable_rethrow(error);
    return serverError("GET /api/me", error);
  }
}
