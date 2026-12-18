import { ConfigError, loadConfig } from "./config.js";
import type { Config } from "./config.js";
import { createApp } from "./app.js";
import { createLogger } from "./logger.js";
import { startServer } from "./start.js";
import { readVersion } from "./version.js";

function loadConfigOrExit(): Config {
  try {
    return loadConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      // The logger needs the config, so it does not exist yet.
      process.stderr.write(`${err.message}\n`);
      process.exit(1);
    }
    throw err;
  }
}

const config = loadConfigOrExit();
const logger = createLogger(config);
const app = createApp({
  logger,
  version: readVersion(),
  startedAt: Date.now(),
});
const { shutdown } = startServer({
  config,
  logger,
  app,
  exit: (code) => {
    process.exit(code);
  },
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}
