import { describe, expect, it } from "vitest";
import { HealthResponseSchema } from "./health.js";

const valid = { status: "ok", version: "0.1.0", uptimeSeconds: 12 };

describe("HealthResponseSchema", () => {
  it("accepts a valid response", () => {
    expect(HealthResponseSchema.parse(valid)).toEqual(valid);
  });

  it("rejects a wrong status", () => {
    expect(
      HealthResponseSchema.safeParse({ ...valid, status: "down" }).success,
    ).toBe(false);
  });

  it("rejects negative or fractional uptime", () => {
    expect(
      HealthResponseSchema.safeParse({ ...valid, uptimeSeconds: -1 }).success,
    ).toBe(false);
    expect(
      HealthResponseSchema.safeParse({ ...valid, uptimeSeconds: 1.5 }).success,
    ).toBe(false);
  });

  it("rejects an empty version", () => {
    expect(
      HealthResponseSchema.safeParse({ ...valid, version: "" }).success,
    ).toBe(false);
  });
});
