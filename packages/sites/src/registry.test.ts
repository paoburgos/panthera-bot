import { describe, expect, it } from "vitest";
import type { SiteAdapter } from "./adapter.js";
import {
  createAdapterRegistry,
  DuplicateAdapterError,
  registry,
} from "./registry.js";

function fakeAdapter(id: string, host: string): SiteAdapter {
  return {
    id,
    displayName: id,
    matchesUrl: (url) => url.hostname === host,
    login: () => Promise.resolve(),
    checkStock: () => Promise.resolve({ inStock: false }),
    addToCart: () => Promise.resolve(),
    checkout: () => Promise.resolve({ ok: true, orderId: "1" }),
  };
}

describe("adapter registry", () => {
  it("looks up an adapter by id", () => {
    const a = fakeAdapter("a", "a.example");
    const reg = createAdapterRegistry([a, fakeAdapter("b", "b.example")]);
    expect(reg.get("a")).toBe(a);
    expect(reg.get("missing")).toBeUndefined();
  });

  it("finds an adapter by URL", () => {
    const a = fakeAdapter("a", "a.example");
    const reg = createAdapterRegistry([a, fakeAdapter("b", "b.example")]);
    expect(reg.findByUrl(new URL("https://a.example/p/1"))).toBe(a);
    expect(reg.findByUrl(new URL("https://unknown.example/"))).toBeUndefined();
  });

  it("throws DuplicateAdapterError on duplicate ids", () => {
    const a = fakeAdapter("a", "a.example");
    const a2 = fakeAdapter("a", "a2.example");
    expect(() => createAdapterRegistry([a, a2])).toThrow(DuplicateAdapterError);
  });

  it("lists adapters in registration order", () => {
    const a = fakeAdapter("a", "a.example");
    const b = fakeAdapter("b", "b.example");
    expect(createAdapterRegistry([a, b]).list()).toEqual([a, b]);
    expect(registry.list()).toHaveLength(0);
  });
});
