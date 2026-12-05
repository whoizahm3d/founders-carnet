import type { ReadinessRead } from '@/types/founder';

export function computeReadinessAverage(item: ReadinessRead): number {
  const dims = item.result?.dimensions ?? [];
  if (dims.length === 0) return 0;
  const total = dims.reduce((sum, d) => sum + d.score, 0);
  return total / dims.length;
}

export function sortReadinessChronologically(
  items: readonly ReadinessRead[]
): ReadinessRead[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const timeA = Date.parse(a.item.created_at);
      const timeB = Date.parse(b.item.created_at);
      const validA = Number.isFinite(timeA);
      const validB = Number.isFinite(timeB);

      if (validA && validB && timeA !== timeB) {
        return timeA - timeB;
      }
      if (a.item.id !== b.item.id) {
        return a.item.id - b.item.id;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}
