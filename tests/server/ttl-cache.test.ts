import { describe, expect, it, vi } from "vitest";
import { createTtlCache } from "@/lib/server/ttl-cache";

describe("createTtlCache", () => {
  it("loads once per window and shares concurrent calls", async () => {
    let clock = 0;
    const load = vi.fn(async () => clock);
    const cache = createTtlCache(load, () => 1000, () => clock);
    await expect(Promise.all([cache.get(), cache.get()])).resolves.toEqual([0, 0]);
    clock = 999;
    await expect(cache.get()).resolves.toBe(0);
    expect(load).toHaveBeenCalledTimes(1);
    clock = 1000;
    await expect(cache.get()).resolves.toBe(1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not cache failures", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValueOnce("ok");
    const cache = createTtlCache(load, () => 1000, () => 0);
    await expect(cache.get()).rejects.toThrow("db down");
    await expect(cache.get()).resolves.toBe("ok");
  });

  it("is bypassed when the window is zero", async () => {
    const load = vi.fn(async () => "fresh");
    const cache = createTtlCache(load, () => 0);
    await cache.get();
    await cache.get();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("still shares one load between concurrent callers when the window is zero", async () => {
    const load = vi.fn(async () => "fresh");
    const cache = createTtlCache(load, () => 0);
    await Promise.all([cache.get(), cache.get(), cache.get()]);
    expect(load).toHaveBeenCalledTimes(1);
    await cache.get();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
