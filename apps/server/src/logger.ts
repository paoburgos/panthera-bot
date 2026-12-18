import { pino } from "pino";
import type { DestinationStream, Logger as PinoLogger } from "pino";
import type { Config } from "./config.js";

export type Logger = PinoLogger;

const SECRET_FIELDS = [
  "password",
  "token",
  "authorization",
  "cookie",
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

const CARD_KEY = /card/i;
const CENSOR = "[Redacted]";

function censorCardKeys(
  value: Record<string, unknown>,
  depth: number,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (CARD_KEY.test(key)) out[key] = CENSOR;
    else if (
      depth === 0 &&
      typeof child === "object" &&
      child !== null &&
      !Array.isArray(child)
    )
      out[key] = censorCardKeys(child as Record<string, unknown>, 1);
    else out[key] = child;
  }
  return out;
}

export function createLogger(
  config: Pick<Config, "logLevel" | "nodeEnv">,
  destination?: DestinationStream,
): Logger {
  const options = {
    level: config.logLevel,
    redact: { paths: [...REDACT_PATHS], censor: CENSOR },
    // fast-redact has no prefix globs, so any key containing "card" (cardNumber,
    // card_holder, creditCard, ...) is censored here at depth 0 and 1.
    formatters: {
      log: (object: Record<string, unknown>) => censorCardKeys(object, 0),
    },
  };
  if (destination) return pino(options, destination);
  if (config.nodeEnv === "development") {
    return pino({ ...options, transport: { target: "pino-pretty" } });
  }
  return pino(options);
}
