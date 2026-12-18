import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { serve } from "@hono/node-server";
import { isLoopbackHost } from "./config.js";
import type { Config } from "./config.js";
import type { Logger } from "./logger.js";

export interface StartOptions {
  readonly config: Config;
  readonly logger: Logger;
  readonly app: { fetch: (req: Request) => Response | Promise<Response> };
  readonly exit: (code: number) => void;
  readonly shutdownTimeoutMs?: number;
}

export function startServer(opts: StartOptions): {
  readonly server: Server;
  readonly shutdown: (signal: string) => Promise<void>;
} {
  const { config, logger, app, exit } = opts;
  const timeoutMs = opts.shutdownTimeoutMs ?? 10_000;

  // Without http2/https options, serve() returns a plain node:http Server.
  const server = serve(
    { fetch: app.fetch, hostname: config.host, port: config.port },
    (info: AddressInfo) => {
      logger.info(`Listening on http://${config.host}:${String(info.port)}`);
      if (!isLoopbackHost(config.host)) {
        logger.warn(
          `HOST ${config.host} is not a loopback address: the bot is reachable from the network`,
        );
      }
    },
  ) as Server;

  // Listen failures (e.g. EADDRINUSE) surface as an "error" event.
  server.on("error", (err: NodeJS.ErrnoException) => {
    logger.fatal(
      { code: err.code },
      `Failed to listen on ${config.host}:${String(config.port)}: ${err.message}`,
    );
    exit(1);
  });

  let shuttingDown: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => {
    shuttingDown ??= new Promise<void>((resolve) => {
      logger.info({ signal }, "Shutting down");
      const timer = setTimeout(() => {
        logger.error("Shutdown timed out; forcing exit");
        exit(1);
        resolve();
      }, timeoutMs);
      server.close(() => {
        clearTimeout(timer);
        exit(0);
        resolve();
      });
      server.closeAllConnections();
    });
    return shuttingDown;
  };

  return { server, shutdown };
}
