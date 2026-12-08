import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
const { readJsonBody } = await import("@/lib/server/http");

const schema = z.object({ name: z.string() }).strict();
const post = (body: string, length: string | null = String(new TextEncoder().encode(body).length)) =>
  new Request("http://localhost/x", { method: "POST", body, headers: length === null ? {} : { "content-length": length } });

async function detailOf(result: Awaited<ReturnType<typeof readJsonBody>>): Promise<string | undefined> {
  return result.ok ? undefined : ((await result.response.json()) as { detail?: string }).detail;
}

describe("readJsonBody", () => {
  it("returns parsed data for a small valid body", async () => {
    expect(await readJsonBody(post('{"name":"a"}'), schema, 64)).toEqual({ ok: true, data: { name: "a" } });
  });

  it.each([
    ["a missing length", post('{"name":"a"}', null)],
    ["a zero length", post('{"name":"a"}', "0")],
    ["an oversized length", post('{"name":"a"}', "999")],
    ["a body larger than its header claims", post(`{"name":"${"a".repeat(100)}"}`, "10")],
  ])("refuses %s", async (_label, request) => {
    expect(await detailOf(await readJsonBody(request, schema, 64))).toBe("body_size");
  });

  it("refuses malformed JSON and unexpected keys", async () => {
    expect(await detailOf(await readJsonBody(post("{not json"), schema, 64))).toBe("invalid_body");
    expect(await detailOf(await readJsonBody(post('{"name":"a","role":"admin"}'), schema, 64))).toBe("invalid_body");
  });
});
