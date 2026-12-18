import { pino } from "pino";
import type {
  Bindings,
  ChildLoggerOptions,
  DestinationStream,
  Logger as PinoLogger,
} from "pino";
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Only plain objects are copied; Errors, arrays, Dates and class instances pass
// through untouched so pino's serializers (e.g. err) still see the real value.
function censorCardKeys(
  value: Record<string, unknown>,
  depth: number,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (CARD_KEY.test(key)) out[key] = CENSOR;
    else if (depth === 0 && isPlainObject(child))
      out[key] = censorCardKeys(child, 1);
    else out[key] = child;
  }
  return out;
}

// pino resets the bindings formatter for child loggers, so child bindings are
// censored by wrapping child() itself.
function guardChildBindings(logger: Logger): Logger {
  const originalChild = logger.child.bind(logger);
  // pino's generic child() signature can't be expressed by a plain wrapper, so
  // the wrapper is cast back to the original type.
  const guarded = (bindings: Bindings, options?: ChildLoggerOptions): Logger =>
    guardChildBindings(originalChild(censorCardKeys(bindings, 0), options));
  logger.child = guarded as unknown as Logger["child"];
  return logger;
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
      bindings: (bindings: Record<string, unknown>) =>
        censorCardKeys(bindings, 0),
    },
  };
  if (destination) return guardChildBindings(pino(options, destination));
  if (config.nodeEnv === "development") {
    return guardChildBindings(
      pino({ ...options, transport: { target: "pino-pretty" } }),
    );
  }
  return guardChildBindings(pino(options));
}
