import { callApi } from "@/lib/report/client-api";
import { publicSpotsResponseSchema, type PublicSpot } from "./spots";

/** Public map data; no sign-in needed. */
export async function getPublicSpots(): Promise<readonly PublicSpot[]> {
  const result = await callApi("/api/spots/public", {}, publicSpotsResponseSchema);
  return result.spots;
}
