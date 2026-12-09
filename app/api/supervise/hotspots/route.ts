import { unstable_rethrow } from "next/navigation";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { loadPatterns } from "@/lib/hotspots/load";
import { patternsResponseSchema } from "@/lib/hotspots/prevention";
import { requireCaller } from "@/lib/server/auth";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

const NO_STORE = "private, no-store";

/**
 * GET /api/supervise/hotspots: places where litter keeps gathering and overall patterns so far,
 * for supervisors and admins. Plain counts from rounded locations; no AI call.
 */
export async function GET(request: Request): Promise<Response> {
  const response = await hotspotsResponse(request);
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

async function hotspotsResponse(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request, REVIEW_ROLES);
    if (!access.ok) {
      return access.response;
    }
    return Response.json(patternsResponseSchema.parse(await loadPatterns(getAdminClient())));
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/supervise/hotspots", error);
  }
}
