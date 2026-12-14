/**
 * Quote and bill totals — one place, used by both quotations and invoices.
 * All amounts are whole rupees.
 */
export interface LineItem {
  unitPrice: number;
  quantity: number;
}

export function billTotals(items: LineItem[], discount = 0, travelFee = 0) {
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const total = subtotal - discount + travelFee;
  return { subtotal, total, valid: total >= 0 };
}
