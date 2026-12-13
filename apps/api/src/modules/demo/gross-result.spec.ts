import { describe, expect, it } from "vitest";
import { grossResult } from "./gross-result";

describe("gross sales result", () => {
  it("calculates gains and losses from the costs of items sold", () => {
    expect(grossResult([{ revenue: 100, items: [{ quantity: 2, unitCost: 30 }] }])).toBe(40);
    expect(grossResult([{ revenue: 40, items: [{ quantity: 2, unitCost: 30 }] }])).toBe(-20);
    expect(grossResult([])).toBe(0);
  });
  it("does not invent a profit when an item's cost is missing", () => {
    expect(grossResult([{ revenue: 100, items: [{ quantity: 1, unitCost: 0 }] }])).toBeNull();
    expect(grossResult([{ revenue: 100, items: [] }])).toBeNull();
  });
});
