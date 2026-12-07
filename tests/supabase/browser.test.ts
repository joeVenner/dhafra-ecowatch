import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = {
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
};
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth }) }));

async function loadModule() {
  vi.resetModules();
  return import("@/lib/supabase/browser");
}

const session = (token: string) => ({ data: { session: { access_token: token } }, error: null });

describe("getAccessToken", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test-key-123");
    auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
    auth.signInAnonymously.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("reuses an existing session", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "existing" } } });
    const { getAccessToken } = await loadModule();
    await expect(getAccessToken()).resolves.toBe("existing");
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it("shares one anonymous sign-in between concurrent first calls", async () => {
    auth.signInAnonymously.mockResolvedValue(session("new-user"));
    const { getAccessToken } = await loadModule();
    const tokens = await Promise.all([getAccessToken(), getAccessToken(), getAccessToken()]);
    expect(tokens).toEqual(["new-user", "new-user", "new-user"]);
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("allows a retry after a failed sign-in", async () => {
    auth.signInAnonymously.mockResolvedValueOnce({ data: { session: null }, error: { message: "offline" } }).mockResolvedValueOnce(session("second-try"));
    const { getAccessToken } = await loadModule();
    await expect(getAccessToken()).rejects.toThrow(/offline/);
    await expect(getAccessToken()).resolves.toBe("second-try");
  });
});
