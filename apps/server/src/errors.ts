import { STATUS_CODES } from "node:http";
import type { Context, ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Logger } from "./logger.js";

export function requestIdOf(c: Context): string | undefined {
  const id: unknown = c.get("requestId");
  return typeof id === "string" ? id : undefined;
}

export function notFoundHandler(c: Context): Response {
  return c.json({ error: "not_found", requestId: requestIdOf(c) }, 404);
}

function snakeCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Responds with generic JSON only: messages and stacks of thrown errors go to
 * the log, never to the client.
 */
export function createErrorHandler(logger: Logger): ErrorHandler {
  return (err, c) => {
    const requestId = requestIdOf(c);
    if (err instanceof HTTPException) {
      const name = snakeCase(STATUS_CODES[err.status] ?? "error");
      return c.json({ error: name }, err.status);
    }
    logger.error({ err, requestId }, "unhandled error");
    return c.json({ error: "internal_error", requestId }, 500);
  };
}
