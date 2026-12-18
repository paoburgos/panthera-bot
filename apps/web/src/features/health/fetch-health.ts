import { HealthResponseSchema, type HealthResponse } from "@panthera/shared";
import { apiClient } from "../../lib/api";

// The slice of the Hono client this feature uses; lets tests pass a stub.
export interface HealthClient {
  api: { health: { $get: () => Promise<Response> } };
}

export async function fetchHealth(
  client: HealthClient = apiClient,
): Promise<HealthResponse> {
  const res = await client.api.health.$get();
  if (!res.ok) {
    throw new Error(`Server returned ${res.status}`);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error("Server returned an invalid response");
  }
  const parsed = HealthResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("Server returned an unexpected response");
  }
  return parsed.data;
}
