import { pino } from "pino";
import type { DestinationStream, Logger as PinoLogger } from "pino";
import type { Config } from "./config.js";

export type Logger = PinoLogger;

const SECRET_FIELDS = [
  "password",
  "token",
  "authorization",
  "cookie",
  "card",
  "cardNumber",
  "cardNum",
  "cardCvv",
  "cardCvc",
  "cardExpiry",
  "cvv",
  "cvc",
] as const;

/** Each secret field at top level and one level deep, plus request headers. */
export const REDACT_PATHS: readonly string[] = [
  ...SECRET_FIELDS,
  ...SECRET_FIELDS.map((field) => `*.${field}`),
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["set-cookie"]',
];

export function createLogger(
  config: Pick<Config, "logLevel" | "nodeEnv">,
  destination?: DestinationStream,
): Logger {
  const options = {
    level: config.logLevel,
    redact: { paths: [...REDACT_PATHS], censor: "[Redacted]" },
  };
  if (destination) return pino(options, destination);
  if (config.nodeEnv === "development") {
    return pino({ ...options, transport: { target: "pino-pretty" } });
  }
  return pino(options);
}
