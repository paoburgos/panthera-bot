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

  // Exit at most once, whichever path (listen failure, close, timeout,
  // forced) gets there first.
  let exited = false;
  const exitOnce = (code: number): void => {
    if (exited) return;
    exited = true;
    exit(code);
  };

  // Before "listening", an "error" event is a listen failure (e.g.
  // EADDRINUSE); later errors are logged without being mislabeled.
  let listened = false;
  server.once("listening", () => {
    listened = true;
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (listened) {
      logger.error({ err }, "Server error");
      return;
    }
    logger.fatal(
      { code: err.code },
      `Failed to listen on ${config.host}:${String(config.port)}: ${err.message}`,
    );
    exitOnce(1);
  });

  let state: "running" | "stopping" | "stopped" = "running";
  let stopped: Promise<void> = Promise.resolve();

  // A connection that finishes its last request after close() stays open as
  // idle keep-alive until the client gives up; close it once it is idle.
  server.on("request", (_req, res) => {
    res.once("finish", () => {
      if (state !== "stopping") return;
      setImmediate(() => {
        server.closeIdleConnections();
      });
    });
  });

  /**
   * Stops accepting connections and exits 0 once in-flight requests finish,
   * or 1 after the timeout. A second call while stopping forces exit 1; calls
   * after shutdown completed are no-ops.
   */
  const shutdown = (signal: string): Promise<void> => {
    if (state === "stopped") return stopped;
    if (state === "stopping") {
      logger.warn({ signal }, "Second signal during shutdown; forcing exit");
      server.closeAllConnections();
      exitOnce(1);
      return stopped;
    }
    state = "stopping";
    logger.info({ signal }, "Shutting down");
    stopped = new Promise<void>((resolve) => {
      const finish = (code: number): void => {
        clearTimeout(timer);
        state = "stopped";
        exitOnce(code);
        resolve();
      };
      const timer = setTimeout(() => {
        logger.error("Shutdown timed out; forcing exit");
        server.closeAllConnections();
        finish(1);
      }, timeoutMs);
      // The timer alone must not keep the process alive.
      timer.unref();
      // Node closes idle keep-alive connections itself; active requests are
      // allowed to finish.
      server.close(() => {
        finish(0);
      });
    });
    return stopped;
  };

  return { server, shutdown };
}
