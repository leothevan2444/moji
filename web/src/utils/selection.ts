export function mergeSelection(current: string[], added: string[], limit = 100): string[] {
  return [...new Set([...current, ...added])].slice(0, limit);
}
