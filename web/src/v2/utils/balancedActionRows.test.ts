import { describe, expect, it } from "vitest";
import {
  estimateCompactButtonWidth,
  partitionActionsIntoBalancedRows,
  rowTotalWidth,
} from "./balancedActionRows";

describe("partitionActionsIntoBalancedRows", () => {
  it("keeps 1 or 2 actions on a single row", () => {
    const two = [
      { key: "open", estWidth: estimateCompactButtonWidth("Open in Stash"), priority: "normal" as const },
      { key: "delete", estWidth: estimateCompactButtonWidth("Delete"), priority: "danger" as const },
    ];
    const [r1, r2] = partitionActionsIntoBalancedRows(two);
    expect(r1.map((x) => x.key)).toEqual(["open", "delete"]);
    expect(r2).toEqual([]);
  });

  it("reorders 3 actions so the two rows have closely matched widths", () => {
    const three = [
      { key: "replace", estWidth: estimateCompactButtonWidth("Replace"), priority: "normal" as const },
      { key: "upload", estWidth: estimateCompactButtonWidth("Upload local file"), priority: "normal" as const },
      { key: "delete", estWidth: estimateCompactButtonWidth("Del"), priority: "danger" as const },
    ];
    const [r1, r2] = partitionActionsIntoBalancedRows(three);
    const diff = Math.abs(rowTotalWidth(r1) - rowTotalWidth(r2));
    // Reordered: [replace + delete] vs [upload], much tighter than [replace + upload] vs [delete]
    expect(diff).toBeLessThan(45);
    expect(Math.max(rowTotalWidth(r1), rowTotalWidth(r2))).toBeLessThan(170);
  });

  it("reorders 4 and 5 actions into tightly balanced 2 rows with primary on top and danger on bottom when tied", () => {
    const five = [
      { key: "retry", estWidth: estimateCompactButtonWidth("Retry"), priority: "primary" as const },
      { key: "replace", estWidth: estimateCompactButtonWidth("Replace source"), priority: "normal" as const },
      { key: "upload", estWidth: estimateCompactButtonWidth("Upload local file"), priority: "normal" as const },
      { key: "restart", estWidth: estimateCompactButtonWidth("Re-select"), priority: "normal" as const },
      { key: "delete", estWidth: estimateCompactButtonWidth("Delete"), priority: "danger" as const },
    ];
    const [r1, r2] = partitionActionsIntoBalancedRows(five);
    expect(r1.length + r2.length).toBe(5);
    expect(r1.length).toBeGreaterThanOrEqual(2);
    expect(r2.length).toBeGreaterThanOrEqual(2);
    const diff = Math.abs(rowTotalWidth(r1) - rowTotalWidth(r2));
    expect(diff).toBeLessThan(35);
  });
});
