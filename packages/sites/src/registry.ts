import type { SiteAdapter } from "./adapter.js";

export class DuplicateAdapterError extends Error {
  constructor(id: string) {
    super(`Duplicate site adapter id: ${id}`);
    this.name = "DuplicateAdapterError";
  }
}

export interface AdapterRegistry {
  get(id: string): SiteAdapter | undefined;
  findByUrl(url: URL): SiteAdapter | undefined;
  list(): readonly SiteAdapter[];
}

export function createAdapterRegistry(
  adapters: readonly SiteAdapter[],
): AdapterRegistry {
  const byId = new Map<string, SiteAdapter>();
  for (const adapter of adapters) {
    if (byId.has(adapter.id)) {
      throw new DuplicateAdapterError(adapter.id);
    }
    byId.set(adapter.id, adapter);
  }
  const all: readonly SiteAdapter[] = Object.freeze([...adapters]);

  return {
    get: (id) => byId.get(id),
    findByUrl: (url) => all.find((adapter) => adapter.matchesUrl(url)),
    list: () => all,
  };
}

// Empty until the first adapter exists.
export const registry = createAdapterRegistry([]);
