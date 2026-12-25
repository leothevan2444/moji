export interface WeightedActionItem {
  readonly key: string;
  readonly estWidth: number;
  readonly priority?: "primary" | "normal" | "danger";
}

const BUTTON_GAP_PX = 4;

/**
 * Estimates rendered compact button width (icon + label + horizontal padding + border)
 * for layout balancing without causing synchronous DOM layout thrashing.
 */
export function estimateCompactButtonWidth(label: string): number {
  let textWidth = 0;
  for (const ch of label) {
    // CJK / full-width characters occupy ~11.5px at 11px font-size; Latin ~6.4px.
    textWidth += ch.charCodeAt(0) > 0xff ? 11.5 : 6.4;
  }
  // 11px icon + 4px gap + 14px horizontal padding + 2px border ≈ 31px chrome
  return Math.ceil(31 + textWidth);
}

export function rowTotalWidth(items: readonly WeightedActionItem[]): number {
  if (items.length === 0) return 0;
  let sum = 0;
  for (const item of items) sum += item.estWidth;
  return sum + BUTTON_GAP_PX * (items.length - 1);
}

/**
 * Partitions action items into 1 or 2 visually balanced rows by minimizing the wider row
 * width (equivalently minimizing the width gap between rows).
 * Tie-breakers prefer:
 *  1. Primary actions on row 1 and danger actions on row 2
 *  2. Row 1 slightly wider than or equal to row 2
 *  3. Fewer order inversions from the input list
 */
export function partitionActionsIntoBalancedRows<T extends WeightedActionItem>(
  items: readonly T[],
): readonly [readonly T[], readonly T[]] {
  const n = items.length;
  if (n <= 2) return [items, []];

  // For n <= 8 (task rows have at most 5 buttons), exact subset search is < 256 iterations.
  const totalMasks = 1 << n;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestRow1: T[] = [];
  let bestRow2: T[] = [];

  for (let mask = 1; mask < totalMasks - 1; mask += 1) {
    const r1: T[] = [];
    const r2: T[] = [];
    for (let i = 0; i < n; i += 1) {
      if ((mask & (1 << i)) !== 0) r1.push(items[i]);
      else r2.push(items[i]);
    }
    const w1 = rowTotalWidth(r1);
    const w2 = rowTotalWidth(r2);
    const maxW = Math.max(w1, w2);
    const diff = Math.abs(w1 - w2);

    // Primary objective: minimize max row width & inter-row width difference
    let score = maxW * 1000 + diff * 10;

    // Gentle tie-breakers (never override a meaningful width improvement):
    if (w1 < w2) score += 40;
    if (r1.some((item) => item.priority === "danger")) score += 25;
    if (r2.some((item) => item.priority === "primary")) score += 30;
    // Prefer keeping contiguous prefixes together when widths tie
    let transitions = 0;
    for (let i = 1; i < n; i += 1) {
      const prevIn1 = (mask & (1 << (i - 1))) !== 0;
      const curIn1 = (mask & (1 << i)) !== 0;
      if (prevIn1 !== curIn1) transitions += 1;
    }
    score += transitions * 5;

    if (score < bestScore) {
      bestScore = score;
      bestRow1 = r1;
      bestRow2 = r2;
    }
  }

  return [bestRow1, bestRow2];
}
