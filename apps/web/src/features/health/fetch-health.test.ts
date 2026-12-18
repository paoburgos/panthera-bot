import { describe, expect, it } from "vitest";
import { fetchHealth, type HealthClient } from "./fetch-health";

function clientReturning(response: Response): HealthClient {
  return { api: { health: { $get: () => Promise.resolve(response) } } };
}

describe("fetchHealth", () => {
  it("returns parsed data for a valid body", async () => {
    const body = { status: "ok", version: "0.1.0", uptimeSeconds: 12 };
    await expect(
      fetchHealth(clientReturning(Response.json(body))),
    ).resolves.toEqual(body);
  });

  it("throws on a non-OK status", async () => {
    await expect(
      fetchHealth(clientReturning(new Response("", { status: 502 }))),
    ).rejects.toThrow("502");
  });

  it("rejects a schema-mismatched body", async () => {
    await expect(
      fetchHealth(clientReturning(Response.json({ status: "ok" }))),
    ).rejects.toThrow();
  });

  it("rejects a non-JSON body", async () => {
    await expect(
      fetchHealth(
        clientReturning(
          new Response("<html>Bad Gateway</html>", { status: 200 }),
        ),
      ),
    ).rejects.toThrow();
  });
});
