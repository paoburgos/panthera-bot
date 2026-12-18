import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { createErrorHandler, notFoundHandler, requestIdOf } from "./errors.js";
import type { Logger } from "./logger.js";
import { createHealthRoutes } from "./routes/health.js";

export interface AppDeps {
  readonly logger: Logger;
  readonly version: string;
  readonly startedAt: number;
  readonly now?: () => number;
}

const MAX_BODY_BYTES = 100 * 1024;

// One chained expression so route types flow into AppType. No CORS middleware.
export function createApp(deps: AppDeps) {
  const { logger } = deps;
  const now = deps.now ?? Date.now;
  return new Hono()
    .use(requestId())
    .use(async (c, next) => {
      const start = performance.now();
      await next();
      const requestIdValue: unknown = c.get("requestId");
      logger.info(
        {
          method: c.req.method,
          path: c.req.path,
          status: c.res.status,
          durationMs: Math.round(performance.now() - start),
          requestId: requestIdValue,
        },
        "request",
      );
    })
    .use(secureHeaders())
    .use(
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: (c) =>
          c.json(
            { error: "payload_too_large", requestId: requestIdOf(c) },
            413,
          ),
      }),
    )
    .route(
      "/api",
      createHealthRoutes({
        version: deps.version,
        startedAt: deps.startedAt,
        now,
      }),
    )
    .notFound(notFoundHandler)
    .onError(createErrorHandler(logger));
}

export type AppType = ReturnType<typeof createApp>;
