/**
 * Which weekly-recap field a vendor invoice feeds.
 *
 * The weekly recap only has McLane (total + food) and Produce fields, so:
 *  - McLane invoices and credits      -> McLane Total / McLane Food
 *  - produce vendors (type PRODUCE, or "produce" in the name) -> Produce
 *  - every other vendor (service, other, other food suppliers)
 *    stays in Accounts Payable only and never changes the recap.
 * Credit memos count negative, so they reduce the week they belong to.
 */
export type RecapBucket = 'MCLANE' | 'PRODUCE' | null;

export function recapBucket(vendorName: string, vendorType?: string | null): RecapBucket {
  if (/mc\s*lane/i.test(vendorName || '')) return 'MCLANE';
  if (vendorType === 'PRODUCE' || /produce/i.test(vendorName || '')) return 'PRODUCE';
  return null;
}

/**
 * Whether an invoice is a food-cost purchase for the monthly inventory food
 * cost: McLane, produce, and other suppliers marked as FOOD (e.g. beverages).
 * Service and other vendors (sanitation, telecom, repairs) are not.
 */
export function countsInFoodCost(vendorName: string, vendorType?: string | null): boolean {
  return recapBucket(vendorName, vendorType) !== null || vendorType === 'FOOD';
}

/** +1 for invoices, -1 for credit memos (stored as positive amounts). */
export function invoiceSign(type: string): 1 | -1 {
  return type === 'CREDIT' ? -1 : 1;
}
