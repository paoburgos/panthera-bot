import { Writable } from "node:stream";
import { createLogger } from "../logger.js";
import type { Logger } from "../logger.js";

/** Test helper: a real logger writing JSON lines to memory at level trace. */
export function createMemoryLogger(): {
  logger: Logger;
  lines(): Record<string, unknown>[];
} {
  let raw = "";
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      raw += chunk.toString();
      callback();
    },
  });
  const logger = createLogger(
    { logLevel: "trace", nodeEnv: "test" },
    destination,
  );
  return {
    logger,
    lines: () =>
      raw
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}
