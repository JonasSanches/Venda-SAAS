export type GrossSale = { revenue: number; items: Array<{ quantity: number; unitCost: number | null }> };

// A zero or missing cost cannot be distinguished from an unfilled product cost.
export function grossResult(sales: GrossSale[]): number | null {
  if (sales.some(sale => sale.items.length === 0 || sale.items.some(item => item.unitCost == null || item.unitCost <= 0))) return null;
  return Number(sales.reduce((total, sale) => total + sale.revenue - sale.items.reduce((sum, item) => sum + item.quantity * item.unitCost!, 0), 0).toFixed(2));
}
