import type { HealthResponse } from "@panthera/shared";
import { useHealth } from "./use-health";

export type HealthState =
  | { kind: "loading" }
  | { kind: "ok"; data: HealthResponse }
  | { kind: "error"; message: string };

export function HealthStatusView({ state }: { state: HealthState }) {
  switch (state.kind) {
    case "loading":
      return <p className="text-muted-foreground">Checking server…</p>;
    case "ok":
      return (
        <div>
          <p className="font-medium text-green-600 dark:text-green-400">
            Server online
          </p>
          <p className="text-sm text-muted-foreground">
            v{state.data.version} · up {state.data.uptimeSeconds} s
          </p>
        </div>
      );
    case "error":
      return (
        <div>
          <p className="font-medium text-destructive">Server unreachable</p>
          <p className="text-sm text-muted-foreground">{state.message}</p>
        </div>
      );
  }
}

export function HealthStatus() {
  const { data, error, isPending } = useHealth();
  const state: HealthState = error
    ? { kind: "error", message: error.message }
    : isPending
      ? { kind: "loading" }
      : { kind: "ok", data };
  return <HealthStatusView state={state} />;
}
