/** Download headers for the public exports; the filename carries the UTC date. */
export function exportHeaders(contentType: string, extension: "csv" | "geojson", now: Date): HeadersInit {
  const date = now.toISOString().slice(0, 10);
  return {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="dhafra-ecowatch-spots-${date}.${extension}"`,
    "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    "X-Content-Type-Options": "nosniff",
  };
}
