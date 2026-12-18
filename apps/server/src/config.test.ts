import { describe, expect, it } from "vitest";
import { ConfigError, isLoopbackHost, loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("uses safe defaults", () => {
    expect(loadConfig({})).toEqual({
      host: "127.0.0.1",
      port: 8787,
      logLevel: "info",
      nodeEnv: "development",
    });
  });

  it("parses valid overrides", () => {
    const config = loadConfig({
      PORT: "9000",
      LOG_LEVEL: "debug",
      NODE_ENV: "production",
    });
    expect(config.port).toBe(9000);
    expect(config.logLevel).toBe("debug");
    expect(config.nodeEnv).toBe("production");
  });

  it.each([
    ["PORT", "0"],
    ["PORT", "70000"],
    ["PORT", "abc"],
    ["LOG_LEVEL", "loud"],
  ])("rejects invalid %s=%s without leaking the value", (name, value) => {
    const run = (): unknown => loadConfig({ [name]: value });
    expect(run).toThrow(ConfigError);
    try {
      run();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain(name);
      expect(message).not.toContain(`"${value}"`);
      if (value === "abc" || value === "loud")
        expect(message).not.toContain(value);
    }
  });
});

describe("isLoopbackHost", () => {
  it.each(["127.0.0.1", "127.0.0.2", "::1", "localhost"])(
    "accepts %s",
    (host) => {
      expect(isLoopbackHost(host)).toBe(true);
    },
  );

  it.each(["0.0.0.0", "192.168.1.5", "::"])("rejects %s", (host) => {
    expect(isLoopbackHost(host)).toBe(false);
  });
});
