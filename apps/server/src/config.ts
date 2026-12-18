import { z } from "zod";

export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace";

export interface Config {
  readonly host: string;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly nodeEnv: "development" | "production" | "test";
}

/** Thrown for invalid environment. The message names variables, never values. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const EnvSchema = z.object({
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .default(8787),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

export function loadConfig(
  env: Readonly<Record<string, string | undefined>>,
): Config {
  const result = EnvSchema.safeParse({
    HOST: env["HOST"],
    PORT: env["PORT"],
    LOG_LEVEL: env["LOG_LEVEL"],
    NODE_ENV: env["NODE_ENV"],
  });
  if (!result.success) {
    const names = [
      ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
    ];
    throw new ConfigError(`Invalid environment variables: ${names.join(", ")}`);
  }
  const { HOST, PORT, LOG_LEVEL, NODE_ENV } = result.data;
  return { host: HOST, port: PORT, logLevel: LOG_LEVEL, nodeEnv: NODE_ENV };
}

export function isLoopbackHost(host: string): boolean {
  return (
    host === "localhost" || host === "::1" || /^127(\.\d{1,3}){3}$/.test(host)
  );
}
