import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it } from "vitest";
import { createErrorHandler } from "./errors.js";
import { createMemoryLogger } from "./test/memory-logger.js";

describe("createErrorHandler", () => {
  it("500 hides internals", async () => {
    const memory = createMemoryLogger();
    const app = new Hono()
      .use(async (c, next) => {
        c.set("requestId", "req-1");
        await next();
      })
      .get("/boom", () => {
        throw new Error("db password is hunter2");
      })
      .onError(createErrorHandler(memory.logger));
    const res = await app.request("/boom");
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(JSON.parse(text)).toEqual({
      error: "internal_error",
      requestId: "req-1",
    });
    expect(text).not.toContain("hunter2");
    expect(text).not.toContain("at ");
    expect(JSON.stringify(memory.lines())).toContain("db password is hunter2");
  });

  it("keeps HTTPException status with a snake_case error", async () => {
    const { logger } = createMemoryLogger();
    const app = new Hono()
      .get("/teapot", () => {
        throw new HTTPException(400, { message: "secret detail" });
      })
      .onError(createErrorHandler(logger));
    const res = await app.request("/teapot");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_request" });
  });
});
