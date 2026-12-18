import type { HealthResponse } from "@panthera/shared";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchHealth } from "./fetch-health";

export function useHealth(): UseQueryResult<HealthResponse> {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => fetchHealth(),
    refetchInterval: 5_000,
    // Show "unreachable" at once; the refetch interval retries.
    retry: false,
  });
}
