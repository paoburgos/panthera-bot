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

function setup(
  overrides: Partial<Config> = {},
  extra: Partial<Pick<StartOptions, "app" | "shutdownTimeoutMs">> = {},
) {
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
  const options: StartOptions = {
    config,
    logger: memory.logger,
    app,
    exit,
    ...extra,
  };
  const started = startServer(options);
  cleanups.push(async () => {
    await started.shutdown("cleanup");
  });
  return { ...started, exit, memory };
}

/** A test app whose single handler waits until the test releases it. */
function slowApp() {
  let entered!: () => void;
  const handlerEntered = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const app: StartOptions["app"] = {
    fetch: async () => {
      entered();
      await released;
      return new Response("done", { status: 200 });
    },
  };
  return { app, handlerEntered, release };
}

function urlOf(server: { address: NetServer["address"] }) {
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${String(port)}/`;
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

  it("shutdown after completion is a no-op", async () => {
    const { server, shutdown, exit } = setup();
    await listening(server);
    await shutdown("SIGINT");
    await shutdown("SIGTERM");
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("waits for an in-flight request before exiting", async () => {
    const slow = slowApp();
    const { server, shutdown, exit } = setup({}, { app: slow.app });
    await listening(server);
    const events: string[] = [];
    exit.mockImplementation((code) => {
      events.push(`exit ${String(code)}`);
    });
    const response = fetch(urlOf(server)).then(async (res) => {
      events.push(`response ${String(res.status)} ${await res.text()}`);
    });
    await slow.handlerEntered;
    const stopped = shutdown("SIGTERM");
    setTimeout(slow.release, 100);
    await response;
    const responseDoneAt = performance.now();
    await stopped;
    expect(events).toEqual(["response 200 done", "exit 0"]);
    // The now-idle keep-alive connection must not hold shutdown open until
    // the client's keep-alive timeout (several seconds).
    expect(performance.now() - responseDoneAt).toBeLessThan(1000);
  });

  it("exits 1 when shutdown times out", async () => {
    const slow = slowApp();
    cleanups.push(() => {
      slow.release();
      return Promise.resolve();
    });
    const { server, shutdown, exit, memory } = setup(
      {},
      { app: slow.app, shutdownTimeoutMs: 50 },
    );
    await listening(server);
    const response = fetch(urlOf(server)).then(
      () => "completed",
      () => "aborted",
    );
    await slow.handlerEntered;
    await shutdown("SIGTERM");
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    // The hanging connection is destroyed rather than left open.
    expect(await response).toBe("aborted");
    expect(memory.lines().some((line) => line["level"] === 50)).toBe(true);
  });

  it("second signal forces exit", async () => {
    const slow = slowApp();
    cleanups.push(() => {
      slow.release();
      return Promise.resolve();
    });
    const { server, shutdown, exit, memory } = setup({}, { app: slow.app });
    await listening(server);
    const response = fetch(urlOf(server)).then(
      () => "completed",
      () => "aborted",
    );
    await slow.handlerEntered;
    void shutdown("SIGTERM");
    expect(exit).not.toHaveBeenCalled();
    void shutdown("SIGINT");
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(memory.lines().some((line) => line["level"] === 40)).toBe(true);
    await response;
  });
});
