import { describe, expect, it } from "vitest";
import { parseCleanupForm } from "@/lib/cleanups/parse-cleanup-form";

const jpeg = () => {
  const bytes = new Uint8Array(4096);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return new Blob([bytes], { type: "image/jpeg" });
};

function form(overrides: Record<string, string | Blob | null> = {}): FormData {
  const base: Record<string, string | Blob | null> = {
    image: jpeg(),
    lat: "23.04",
    lng: "53.79",
    accuracy_m: "8",
    captured_at: "2026-12-08T10:00:00Z",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(base)) {
    if (value !== null) {
      data.append(key, value);
    }
  }
  return data;
}

describe("parseCleanupForm", () => {
  it("parses a valid after photo without kg or bags", async () => {
    const result = await parseCleanupForm(form());
    expect(result.ok && result.value).toMatchObject({ location: { lat: 23.04, lng: 53.79 }, kgRemoved: null, bagsFilled: null });
  });

  it("parses optional kg and bags, treating empty as not given", async () => {
    const result = await parseCleanupForm(form({ kg_removed: "3.5", bags_filled: "" }));
    expect(result.ok && result.value).toMatchObject({ kgRemoved: 3.5, bagsFilled: null });
  });

  it("rejects bad numbers, fractional bags and non-JPEG images", async () => {
    const result = await parseCleanupForm(form({ kg_removed: "-1", bags_filled: "1.5", image: new Blob([new Uint8Array(4096)]) }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.join(" ")).toMatch(/kg_removed/);
      expect(result.problems.join(" ")).toMatch(/bags_filled/);
      expect(result.problems.join(" ")).toMatch(/not a JPEG/);
    }
  });

  it("requires location and time", async () => {
    const result = await parseCleanupForm(form({ lat: null, captured_at: "yesterday" }));
    expect(result.ok).toBe(false);
  });
});

describe("parseCleanupForm limits", () => {
  it("rejects amounts above the caps", async () => {
    expect((await parseCleanupForm(form({ kg_removed: "10001" }))).ok).toBe(false);
    expect((await parseCleanupForm(form({ bags_filled: "1001" }))).ok).toBe(false);
  });

  it("rejects missing, tiny and oversized images", async () => {
    expect((await parseCleanupForm(form({ image: null }))).ok).toBe(false);
    expect((await parseCleanupForm(form({ image: new Blob([new Uint8Array([0xff, 0xd8, 0xff])]) }))).ok).toBe(false);
    const huge = new Uint8Array(3 * 1024 * 1024);
    huge.set([0xff, 0xd8, 0xff]);
    expect((await parseCleanupForm(form({ image: new Blob([huge]) }))).ok).toBe(false);
  });

  it("requires a timezone on the capture time", async () => {
    expect((await parseCleanupForm(form({ captured_at: "2026-12-08T10:00:00" }))).ok).toBe(false);
  });
});
