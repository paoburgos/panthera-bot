import { HealthResponseSchema } from "@panthera/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createMemoryLogger } from "./test/memory-logger.js";

function setup() {
  const memory = createMemoryLogger();
  const app = createApp({
    logger: memory.logger,
    version: "1.2.3",
    startedAt: 0,
    now: () => 42_900,
  });
  return { app, lines: () => memory.lines() };
}

describe("app", () => {
  it("GET /api/health returns ok", async () => {
    const { app } = setup();
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    const body = HealthResponseSchema.parse(await res.json());
    expect(body.uptimeSeconds).toBe(42);
    expect(body.version).toBe("1.2.3");
  });

  it("sets security headers", async () => {
    const { app } = setup();
    const res = await app.request("/api/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).not.toBeNull();
  });

  it("returns a request id", async () => {
    const { app } = setup();
    const res = await app.request("/api/health");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("logs each request with method, path, status and request id", async () => {
    const { app, lines } = setup();
    const res = await app.request("/api/health");
    const entry = lines().find((line) => line["path"] === "/api/health");
    expect(entry).toMatchObject({
      method: "GET",
      path: "/api/health",
      status: 200,
      requestId: res.headers.get("x-request-id"),
    });
    expect(typeof entry?.["durationMs"]).toBe("number");
  });

  it("404 for unknown routes", async () => {
    const { app } = setup();
    const res = await app.request("/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "not_found",
      requestId: res.headers.get("x-request-id"),
    });
  });

  it("413 for oversized body", async () => {
    const { app } = setup();
    const res = await app.request("/api/health", {
      method: "POST",
      headers: { "content-length": "200000" },
      body: "x".repeat(200_000),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({
      error: "payload_too_large",
      requestId: res.headers.get("x-request-id"),
    });
  });

  it("no CORS headers", async () => {
    const { app } = setup();
    const res = await app.request("/api/health", {
      headers: { Origin: "https://evil.example" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
