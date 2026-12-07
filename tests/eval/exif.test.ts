import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasExifMetadata } from "@/lib/eval/exif";

function segment(marker: number, payload: readonly number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const jpeg = (...segments: number[][]) => new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 2, 0xff, 0xd9]);

describe("hasExifMetadata", () => {
  it("finds an EXIF block after other segments", () => {
    expect(hasExifMetadata(jpeg(segment(0xe0, ascii("JFIF\0")), segment(0xe1, [...ascii("Exif\0\0"), 0x4d, 0x4d])))).toBe(true);
  });
  it("ignores JFIF-only files, XMP-free APP1 and non-JPEGs", () => {
    expect(hasExifMetadata(jpeg(segment(0xe0, ascii("JFIF\0"))))).toBe(false);
    expect(hasExifMetadata(jpeg(segment(0xe1, ascii("http://ns.adobe"))))).toBe(false);
    expect(hasExifMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });
});

const EVAL_DIR = path.resolve(import.meta.dirname, "../../eval");

async function jpegFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(directory, entry.name);
      return entry.isDirectory() ? jpegFiles(full) : Promise.resolve(/\.jpe?g$/i.test(entry.name) ? [full] : []);
    }),
  );
  return nested.flat();
}

describe("committed eval photos", () => {
  it("carry no EXIF metadata (location, time, device)", async () => {
    const files = [...(await jpegFiles(path.join(EVAL_DIR, "images"))), ...(await jpegFiles(path.join(EVAL_DIR, "pairs")))];
    const withExif: string[] = [];
    for (const file of files) {
      if (hasExifMetadata(new Uint8Array(await readFile(file)))) {
        withExif.push(path.relative(EVAL_DIR, file));
      }
    }
    expect(withExif, "strip metadata: exiftool -all= <files>").toEqual([]);
  });
});
