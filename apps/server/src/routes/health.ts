import type { HealthResponse } from "@panthera/shared";
import { Hono } from "hono";

export interface HealthDeps {
  readonly version: string;
  readonly startedAt: number;
  readonly now: () => number;
}

export function createHealthRoutes(deps: HealthDeps) {
  return new Hono().get("/health", (c) => {
    const body = {
      status: "ok",
      version: deps.version,
      uptimeSeconds: Math.floor((deps.now() - deps.startedAt) / 1000),
    } satisfies HealthResponse;
    return c.json(body);
  });
}
