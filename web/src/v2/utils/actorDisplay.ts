export interface ActorDisplayItem {
  readonly name: string;
  readonly id: string | null;
}

/**
 * Merges the complete StashBox performer name list with Stash-linked performers.
 * Performers present in Stash receive their link ID; performers not yet in Stash
 * remain visible as plain text (`id: null`) instead of being hidden.
 */
export function mergeActorLinks(
  performerNames: readonly string[] | null | undefined,
  stashPerformers: readonly { readonly id: string; readonly name: string }[] | null | undefined,
): ActorDisplayItem[] {
  const byLowerName = new Map<string, { readonly id: string; readonly name: string }>();
  for (const performer of stashPerformers ?? []) {
    const trimmed = performer.name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!byLowerName.has(key)) {
      byLowerName.set(key, { id: performer.id, name: trimmed });
    }
  }

  const seenNames = new Set<string>();
  const seenIds = new Set<string>();
  const result: ActorDisplayItem[] = [];

  for (const rawName of performerNames ?? []) {
    const trimmed = rawName.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);

    const matched = byLowerName.get(key);
    if (matched) {
      seenIds.add(matched.id);
      result.push({ name: matched.name, id: matched.id });
    } else {
      result.push({ name: trimmed, id: null });
    }
  }

  for (const performer of stashPerformers ?? []) {
    const trimmed = performer.name.trim();
    if (!trimmed || seenIds.has(performer.id)) continue;
    const key = trimmed.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    seenIds.add(performer.id);
    result.push({ name: trimmed, id: performer.id });
  }

  return result;
}
