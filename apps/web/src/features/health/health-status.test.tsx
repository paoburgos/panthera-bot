import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HealthStatusView } from "./health-status";

describe("HealthStatusView", () => {
  it("renders loading state", () => {
    render(<HealthStatusView state={{ kind: "loading" }} />);
    expect(screen.getByText("Checking server…")).toBeInTheDocument();
  });

  it("renders ok state", () => {
    render(
      <HealthStatusView
        state={{
          kind: "ok",
          data: { status: "ok", version: "0.1.0", uptimeSeconds: 12 },
        }}
      />,
    );
    expect(screen.getByText("Server online")).toBeInTheDocument();
    expect(screen.getByText(/v0\.1\.0/)).toBeInTheDocument();
    expect(screen.getByText(/12\s*s/)).toBeInTheDocument();
  });

  it("renders unreachable state", () => {
    render(
      <HealthStatusView
        state={{ kind: "error", message: "Server returned 502" }}
      />,
    );
    expect(screen.getByText("Server unreachable")).toBeInTheDocument();
    expect(screen.getByText("Server returned 502")).toBeInTheDocument();
  });
});
