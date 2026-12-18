import type { AppType } from "@panthera/server/app";
import { hc } from "hono/client";

// Type-only import: no server code is bundled into the web app.
export const apiClient = hc<AppType>("/");
