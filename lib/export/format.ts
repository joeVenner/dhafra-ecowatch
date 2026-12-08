import type { PublicSpot } from "@/lib/public/spots";

/**
 * Anonymised spot-level export (US-8): one row per spot, rounded coordinates, labels,
 * status, dates and counts. Built only from public spots, so no people or photos.
 * Times are cut to the UTC date: with a ~110 m location, a minute-precise time on a
 * single-report spot could tell someone who saw a person there that they reported it.
 */

/** "2026-12-07T10:42:13Z" → "2026-12-07"; null stays null. */
export function toExportDate(timestamp: string | null): string | null {
  if (timestamp === null) {
    return null;
  }
  const time = Date.parse(timestamp);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}

export const EXPORT_COLUMNS = [
  "status",
  "lat",
  "lng",
  "waste_types",
  "amount",
  "animal_risk",
  "priority_level",
  "report_count",
  "first_reported_on",
  "cleaned_on",
  "kg_removed",
  "bags_filled",
  "is_sample",
] as const;

type CellValue = string | number | null;

/**
 * Quotes a CSV cell (RFC 4180) and neutralises spreadsheet formulas: a text cell starting
 * with = + - @ or a control character is prefixed with ' so Excel shows it as text.
 */
export function csvCell(value: CellValue): string {
  if (value === null) {
    return "";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function exportRow(spot: PublicSpot): readonly CellValue[] {
  return [
    spot.status,
    spot.lat,
    spot.lng,
    spot.wasteTypes.join(";"),
    spot.amount,
    spot.animalRisk,
    spot.priorityLevel,
    spot.reportCount,
    toExportDate(spot.firstReportedAt),
    toExportDate(spot.cleanedAt),
    spot.kgRemoved,
    spot.bagsFilled,
    spot.isSample ? "yes" : "no",
  ];
}

export function toCsv(spots: readonly PublicSpot[]): string {
  const lines = [EXPORT_COLUMNS.join(","), ...spots.map((spot) => exportRow(spot).map(csvCell).join(","))];
  return `${lines.join("\r\n")}\r\n`;
}

export interface GeoJsonFeatureCollection {
  readonly type: "FeatureCollection";
  readonly features: readonly {
    readonly type: "Feature";
    readonly geometry: { readonly type: "Point"; readonly coordinates: readonly [number, number] };
    readonly properties: Readonly<Record<string, CellValue | readonly string[]>>;
  }[];
}

/** GeoJSON (RFC 7946): coordinates are [longitude, latitude]. */
export function toGeoJson(spots: readonly PublicSpot[]): GeoJsonFeatureCollection {
  return {
    type: "FeatureCollection",
    features: spots.map((spot) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [spot.lng, spot.lat] },
      properties: {
        status: spot.status,
        waste_types: spot.wasteTypes,
        amount: spot.amount,
        animal_risk: spot.animalRisk,
        priority_level: spot.priorityLevel,
        report_count: spot.reportCount,
        first_reported_on: toExportDate(spot.firstReportedAt),
        cleaned_on: toExportDate(spot.cleanedAt),
        kg_removed: spot.kgRemoved,
        bags_filled: spot.bagsFilled,
        is_sample: spot.isSample ? "yes" : "no",
      },
    })),
  };
}
