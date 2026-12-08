import type { DimensionKey, ReadinessRead } from '@/types/founder';

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  problem_clarity: 'Problem clarity',
  market_definition: 'Market definition',
  differentiation: 'Differentiation',
  business_model_coherence: 'Business model',
  traction: 'Traction',
  team: 'Team',
  scalability: 'Scalability',
};

export function formatDimensionLabel(dimension: string): string {
  const key = dimension as DimensionKey;
  return DIMENSION_LABELS[key] ?? dimension.replace(/_/g, ' ');
}

export interface ReadinessLevelInfo {
  level: string;
  label: string;
  range: string;
  minScore: number;
  description: string;
}

export const READINESS_LEVELS: ReadinessLevelInfo[] = [
  {
    level: '1',
    label: 'Foundational',
    range: '1.0 to 1.9',
    minScore: 1.0,
    description: 'Early concept where the problem, customer, or solution is still largely untested.',
  },
  {
    level: '2',
    label: 'Emerging',
    range: '2.0 to 2.7',
    minScore: 2.0,
    description: 'Initial direction supported by early customer conversations or a prototype.',
  },
  {
    level: '3',
    label: 'Traction ready',
    range: '2.8 to 3.4',
    minScore: 2.8,
    description: 'Working product with early usage, clearer pricing, and initial validation.',
  },
  {
    level: '4',
    label: 'Scale',
    range: '3.5 to 4.4',
    minScore: 3.5,
    description: 'Repeatable customer acquisition and growing revenue with stronger unit economics.',
  },
  {
    level: '5',
    label: 'Institutional',
    range: '4.5 to 5.0',
    minScore: 4.5,
    description: 'Consistent metrics, defensible positioning, and team depth ready for formal diligence.',
  },
];

export function getReadinessLevel(score: number): string {
  if (score >= 4.5) return 'Institutional';
  if (score >= 3.5) return 'Scale';
  if (score >= 2.8) return 'Traction ready';
  if (score >= 2.0) return 'Emerging';
  return 'Foundational';
}

export function scoreToPercent(score: number): number {
  if (!Number.isFinite(score)) return 0;
  const clamped = Math.max(1, Math.min(5, score));
  return ((clamped - 1) / 4) * 100;
}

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
