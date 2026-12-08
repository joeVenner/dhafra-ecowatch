import { unstable_rethrow } from "next/navigation";
import { latestVoiceNotes, type VoiceNote, type VoiceNoteRow } from "@/lib/voice/notes";
import { buildWorklist, WORKLIST_FETCH_LIMIT, WORKLIST_STATUSES, type Coordinates, type SpotRow } from "@/lib/responders/worklist";
import { REVIEW_ROLES, WORKER_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/** Signed photo links last long enough to work the list (the page refreshes them), not to be shared around. */
const PHOTO_URL_TTL_S = 15 * 60;

interface DetailRow {
  readonly id: string;
  readonly lat: number;
  readonly lng: number;
  readonly photo_path: string | null;
}

/**
 * GET /api/responder/worklist: active spots for responders, with exact coordinates.
 * Exact locations never leave the server except through responder-only routes like this.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request, WORKER_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const admin = getAdminClient();
    const { data: rows, error: spotsError } = await admin
      .from("spots")
      .select(
        "id, status, waste_types, amount, animal_risk, priority_level, priority_score, priority_reasons, is_hazard, needs_review, report_count, first_reported_at, claimed_by, assigned_to",
      )
      .in("status", [...WORKLIST_STATUSES])
      .order("priority_score", { ascending: false })
      .limit(WORKLIST_FETCH_LIMIT);
    if (spotsError) {
      return serverError("worklist spots", spotsError);
    }
    const spotRows = (rows ?? []) as SpotRow[];
    if (spotRows.length === WORKLIST_FETCH_LIMIT) {
      console.error("[api] worklist hit the fetch limit; lowest-score spots are not considered", WORKLIST_FETCH_LIMIT);
    }
    if (spotRows.length === 0) {
      return Response.json({ spots: [], isTruncated: false });
    }

    const { data: details, error: detailsError } = await admin.rpc("worklist_details", { spot_ids: spotRows.map((row) => row.id) });
    if (detailsError) {
      return serverError("worklist details", detailsError);
    }
    const detailRows = (details ?? []) as DetailRow[];
    const coordinates = new Map<string, Coordinates>(detailRows.map((d) => [d.id, { lat: d.lat, lng: d.lng }]));

    const photoUrls = new Map<string, string>();
    const paths = detailRows.flatMap((d) => (d.photo_path ? [d.photo_path] : []));
    if (paths.length > 0) {
      const { data: signed, error: signError } = await admin.storage.from("photos").createSignedUrls(paths, PHOTO_URL_TTL_S);
      if (signError) {
        // Photos are helpful, not essential: the list still works without them.
        console.error("[api] worklist photo signing failed", signError);
      } else {
        const urlByPath = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
        for (const detail of detailRows) {
          const url = detail.photo_path ? urlByPath.get(detail.photo_path) : undefined;
          if (url) {
            photoUrls.set(detail.id, url);
          }
        }
      }
    }

    const { spots, skippedIds, isTruncated } = buildWorklist(spotRows, coordinates, photoUrls, caller.userId, REVIEW_ROLES.includes(caller.role));
    if (skippedIds.length > 0) {
      console.error("[api] worklist skipped malformed spots", skippedIds);
    }

    // Voice notes for the listed spots only; a failure here should not hide the worklist.
    let voiceNotes: ReadonlyMap<string, VoiceNote> = new Map();
    if (spots.length > 0) {
      const { data: noteRows, error: notesError } = await admin
        .from("reports")
        .select("spot_id, transcript_original, transcript_en, transcript_ar")
        .in("spot_id", spots.map((spot) => spot.id))
        .not("transcript_original", "is", null)
        .order("created_at", { ascending: false })
        .limit(WORKLIST_FETCH_LIMIT);
      if (notesError) {
        console.error("[api] worklist voice notes failed", notesError);
      } else {
        voiceNotes = latestVoiceNotes((noteRows ?? []) as VoiceNoteRow[]);
      }
    }
    return Response.json({ spots: spots.map((spot) => ({ ...spot, voiceNote: voiceNotes.get(spot.id) ?? null })), isTruncated });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/responder/worklist", error);
  }
}
