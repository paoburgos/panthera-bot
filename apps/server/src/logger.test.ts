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
});
