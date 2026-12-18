// First draft of the site adapter contract; expected to change (spec §9).

export interface ProductRef {
  readonly url: string;
  readonly sku?: string;
  readonly variant?: string;
}

export type StockStatus =
  | {
      readonly inStock: true;
      /** Integer minor units (cents). */
      readonly priceMinor: number;
      readonly currency: string;
    }
  | { readonly inStock: false };

export type CheckoutResult =
  | { readonly ok: true; readonly orderId: string }
  | { readonly ok: false; readonly reason: string };

export interface SiteAdapter {
  readonly id: string;
  readonly displayName: string;
  matchesUrl(url: URL): boolean;
  login(signal: AbortSignal): Promise<void>;
  checkStock(product: ProductRef, signal: AbortSignal): Promise<StockStatus>;
  addToCart(
    product: ProductRef,
    quantity: number,
    signal: AbortSignal,
  ): Promise<void>;
  checkout(signal: AbortSignal): Promise<CheckoutResult>;
}
