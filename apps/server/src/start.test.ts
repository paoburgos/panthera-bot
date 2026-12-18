import { createServer } from "node:net";
import type { AddressInfo, Server as NetServer } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import type { Config } from "./config.js";
import { startServer } from "./start.js";
import type { StartOptions } from "./start.js";
import { createMemoryLogger } from "./test/memory-logger.js";

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

function setup(overrides: Partial<Config> = {}) {
  const memory = createMemoryLogger();
  const exit = vi.fn<(code: number) => void>();
  const config: Config = {
    host: "127.0.0.1",
    port: 0,
    logLevel: "trace",
    nodeEnv: "test",
    ...overrides,
  };
  const app = createApp({
    logger: memory.logger,
    version: "0.0.0-test",
    startedAt: Date.now(),
  });
  const options: StartOptions = { config, logger: memory.logger, app, exit };
  const started = startServer(options);
  cleanups.push(async () => {
    await started.shutdown("cleanup");
  });
  return { ...started, exit, memory };
}

function listening(server: { listening: boolean; once: NetServer["once"] }) {
  return server.listening
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        server.once("listening", resolve);
      });
}

describe("startServer", () => {
  it("listens on loopback and serves health", async () => {
    const { server, shutdown, exit } = setup();
    await listening(server);
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${String(port)}/api/health`);
    expect(res.status).toBe(200);
    await shutdown("SIGTERM");
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("exits 1 when the port is taken", async () => {
    const blocker = createServer();
    await new Promise<void>((resolve) =>
      blocker.listen(0, "127.0.0.1", resolve),
    );
    cleanups.push(
      () =>
        new Promise<void>((resolve) => {
          blocker.close(() => {
            resolve();
          });
        }),
    );
    const { port } = blocker.address() as AddressInfo;
    const { exit, memory } = setup({ port });
    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledWith(1);
    });
    const fatal = memory.lines().filter((line) => line["level"] === 60);
    expect(fatal).toHaveLength(1);
    expect(JSON.stringify(fatal[0])).toContain(String(port));
  });

  it("warns when host is not loopback", async () => {
    const { server, memory, shutdown } = setup({ host: "0.0.0.0" });
    await listening(server);
    expect(memory.lines().some((line) => line["level"] === 40)).toBe(true);
    await shutdown("SIGTERM");
  });

  it("shutdown is idempotent", async () => {
    const { server, shutdown, exit } = setup();
    await listening(server);
    await Promise.all([shutdown("SIGINT"), shutdown("SIGTERM")]);
    expect(exit).toHaveBeenCalledTimes(1);
  });
});
