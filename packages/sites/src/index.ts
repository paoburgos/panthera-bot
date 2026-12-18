export type {
  CheckoutResult,
  ProductRef,
  SiteAdapter,
  StockStatus,
} from "./adapter.js";
export {
  createAdapterRegistry,
  DuplicateAdapterError,
  registry,
  type AdapterRegistry,
} from "./registry.js";
