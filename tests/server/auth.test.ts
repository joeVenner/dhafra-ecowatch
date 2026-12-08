import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

interface FakeUser {
  readonly id: string;
  readonly is_anonymous: boolean;
  readonly email?: string;
}
interface FakeProfile {
  readonly role: string;
  readonly is_disabled: boolean;
}

const state: { user: FakeUser | null; profile: FakeProfile | null } = { user: null, profile: null };

vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: state.user ? null : new Error("bad token") }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.profile, error: null }) }) }) }),
  }),
}));

const { requireCaller } = await import("@/lib/server/auth");

function request(authorization?: string): Request {
  return new Request("http://localhost/api/x", { headers: authorization ? { authorization } : {} });
}

async function errorOf(result: Awaited<ReturnType<typeof requireCaller>>): Promise<{ status: number; body: unknown }> {
  if (result.ok) throw new Error("expected a refusal");
  return { status: result.response.status, body: await result.response.json() };
}

describe("requireCaller", () => {
  beforeEach(() => {
    state.user = { id: "u1", is_anonymous: false };
    state.profile = { role: "responder", is_disabled: false };
  });

  it("refuses requests without a bearer token or with an unknown token", async () => {
    expect((await errorOf(await requireCaller(request()))).status).toBe(401);
    expect((await errorOf(await requireCaller(request("Bearer ")))).status).toBe(401);
    state.user = null;
    expect((await errorOf(await requireCaller(request("Bearer t")))).status).toBe(401);
  });

  it("accepts an allowed role and returns the caller from the database", async () => {
    const result = await requireCaller(request("Bearer t"), ["responder", "admin"]);
    expect(result).toMatchObject({ ok: true, caller: { userId: "u1", role: "responder", isDisabled: false } });
  });

  it("refuses roles outside the allowed list", async () => {
    state.profile = { role: "reporter", is_disabled: false };
    expect(await errorOf(await requireCaller(request("Bearer t"), ["responder"]))).toEqual({ status: 403, body: { error: "forbidden" } });
  });

  it("refuses disabled accounts even without a role list", async () => {
    state.profile = { role: "admin", is_disabled: true };
    expect(await errorOf(await requireCaller(request("Bearer t")))).toEqual({ status: 403, body: { error: "forbidden", detail: "account_disabled" } });
  });

  it("refuses review roles on anonymous sessions, but not workers", async () => {
    state.user = { id: "u1", is_anonymous: true };
    state.profile = { role: "supervisor", is_disabled: false };
    expect((await errorOf(await requireCaller(request("Bearer t")))).body).toMatchObject({ detail: "staff_account_required" });
    state.profile = { role: "responder", is_disabled: false };
    expect((await requireCaller(request("Bearer t"), ["responder"])).ok).toBe(true);
  });

  it("fails loudly on a role the code does not know", async () => {
    state.profile = { role: "superuser", is_disabled: false };
    await expect(requireCaller(request("Bearer t"))).rejects.toThrow(/Unknown role/);
  });
});
