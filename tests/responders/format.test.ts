import { describe, expect, it } from "vitest";
import { formatAge, formatDistance } from "@/lib/responders/format";

describe("formatDistance", () => {
  it("rounds metres to tens and switches to km past 1 km", () => {
    expect(formatDistance(234, "en")).toBe("230 m");
    expect(formatDistance(2345, "en")).toBe("2.3 km");
  });

  it("formats in Arabic", () => {
    expect(formatDistance(2345, "ar")).toMatch(/كم/);
  });
});

describe("formatAge", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  it("picks the largest whole unit", () => {
    expect(formatAge(new Date("2026-12-06T11:00:00Z"), now, "en")).toBe("2 days ago");
    expect(formatAge(new Date("2026-12-08T09:30:00Z"), now, "en")).toBe("2 hours ago");
    expect(formatAge(new Date("2026-12-08T11:55:00Z"), now, "en")).toBe("5 minutes ago");
  });

  it("treats future or very recent times as now", () => {
    expect(formatAge(new Date("2026-12-08T12:00:30Z"), now, "en")).toBe("this minute");
  });
});
