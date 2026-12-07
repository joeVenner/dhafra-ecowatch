import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { toCsv } from "@/lib/export/format";
import { exportHeaders } from "@/lib/export/headers";
import { fetchPublicSpots } from "@/lib/public/fetch-public-spots";
import { serverError } from "@/lib/server/http";

/** GET /api/export.csv: anonymised spot-level export (US-8). No sign-in, no personal data. */
export async function GET(): Promise<Response> {
  try {
    await connection();
    // A UTF-8 byte-order mark lets Excel read the file as UTF-8.
    return new Response(`﻿${toCsv(await fetchPublicSpots())}`, {
      headers: exportHeaders("text/csv; charset=utf-8", "csv", new Date()),
    });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/export.csv", error);
  }
}
