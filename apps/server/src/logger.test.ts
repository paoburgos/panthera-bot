import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger } from "./logger.js";

describe("createLogger", () => {
  it("redacts secret fields", () => {
    let raw = "";
    const destination = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        raw += chunk.toString();
        callback();
      },
    });
    const logger = createLogger(
      { logLevel: "info", nodeEnv: "test" },
      destination,
    );

    logger.info({
      password: "hunter2",
      user: { token: "abc" },
      req: { headers: { authorization: "Bearer x", cookie: "s=1" } },
    });

    const line = JSON.parse(raw) as {
      password: string;
      user: { token: string };
      req: { headers: { authorization: string; cookie: string } };
    };
    expect(line.password).toBe("[Redacted]");
    expect(line.user.token).toBe("[Redacted]");
    expect(line.req.headers.authorization).toBe("[Redacted]");
    expect(line.req.headers.cookie).toBe("[Redacted]");
    for (const secret of ["hunter2", "abc", "Bearer x", "s=1"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("redacts card-prefixed and card-containing fields at top level and one level deep", () => {
    let raw = "";
    const destination = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        raw += chunk.toString();
        callback();
      },
    });
    const logger = createLogger(
      { logLevel: "info", nodeEnv: "test" },
      destination,
    );

    logger.info({
      cardNumber: "4111111111111111",
      card_holder: "Jane Doe",
      cardholderName: "Jane Doe",
      payment: { cardCvv: "123", creditCard: "5500000000000004" },
      ok: "visible",
    });

    const line = JSON.parse(raw) as Record<string, unknown>;
    expect(line["cardNumber"]).toBe("[Redacted]");
    expect(line["card_holder"]).toBe("[Redacted]");
    expect(line["cardholderName"]).toBe("[Redacted]");
    expect(line["payment"]).toEqual({
      cardCvv: "[Redacted]",
      creditCard: "[Redacted]",
    });
    expect(line["ok"]).toBe("visible");
    for (const secret of [
      "4111111111111111",
      "Jane Doe",
      "123",
      "5500000000000004",
    ]) {
      expect(raw).not.toContain(secret);
    }
  });

  describe("with an in-memory destination", () => {
    function setup(): {
      logger: ReturnType<typeof createLogger>;
      raw(): string;
    } {
      let raw = "";
      const destination = new Writable({
        write(chunk: Buffer, _encoding, callback) {
          raw += chunk.toString();
          callback();
        },
      });
      return {
        logger: createLogger(
          { logLevel: "info", nodeEnv: "test" },
          destination,
        ),
        raw: () => raw,
      };
    }

    it("keeps err message and stack for { err }", () => {
      const ctx = setup();
      ctx.logger.error({ err: new Error("boom") }, "m");
      const line = JSON.parse(ctx.raw()) as {
        err: { message: string; stack: string };
      };
      expect(line.err.message).toBe("boom");
      expect(line.err.stack).toContain("boom");
    });

    it("keeps err message when logging an Error directly", () => {
      const ctx = setup();
      ctx.logger.error(new Error("boom2"));
      const line = JSON.parse(ctx.raw()) as { err: { message: string } };
      expect(line.err.message).toBe("boom2");
    });

    it("redacts card keys in child bindings", () => {
      const ctx = setup();
      ctx.logger.child({ cardZ: "4111" }).info("x");
      const line = JSON.parse(ctx.raw()) as Record<string, unknown>;
      expect(line["cardZ"]).toBe("[Redacted]");
      expect(ctx.raw()).not.toContain("4111");
    });

    it("does not mutate the caller's object", () => {
      const ctx = setup();
      const payload = { cardNumber: "4111", nested: { cardCvv: "123" } };
      ctx.logger.info(payload);
      expect(payload).toEqual({
        cardNumber: "4111",
        nested: { cardCvv: "123" },
      });
    });

    it("keeps outer bindings for nested children", () => {
      const ctx = setup();
      ctx.logger.child({ a: 1 }).child({ b: 2 }).info("x");
      const line = JSON.parse(ctx.raw()) as Record<string, unknown>;
      expect(line["a"]).toBe(1);
      expect(line["b"]).toBe(2);
    });

    it("keeps an intermediate child level", () => {
      const ctx = setup();
      const nested = ctx.logger
        .child({ a: 1 }, { level: "warn" })
        .child({ b: 2 });
      nested.info("x");
      expect(ctx.raw()).toBe("");
      nested.warn("y");
      expect(ctx.raw()).toContain('"msg":"y"');
    });

    it("redacts card bindings of nested children", () => {
      const ctx = setup();
      ctx.logger.child({ a: 1 }).child({ cardQ: "4111" }).info("x");
      const line = JSON.parse(ctx.raw()) as Record<string, unknown>;
      expect(line["cardQ"]).toBe("[Redacted]");
      expect(ctx.raw()).not.toContain("4111");
    });
  });
});
