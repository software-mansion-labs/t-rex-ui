import type { FeedVariant, RotationStrategy } from './types';

// Keep in line with bannercms packages/core/src/selection.ts.

const MINUTE = 60_000;

export const timeBucket = (nowMs: number, slotMinutes: number): number =>
  Math.floor(nowMs / (Math.max(1, slotMinutes) * MINUTE));

const mod = (value: number, n: number) => ((value % n) + n) % n;
const clampUnit = (value: number) =>
  Number.isFinite(value) ? Math.min(Math.max(value, 0), 1 - Number.EPSILON) : 0;

export const selectVariant = (
  variants: readonly FeedVariant[],
  strategy: RotationStrategy,
  bucket: number,
  seed: number
): FeedVariant | null => {
  if (variants.length === 0) return null;
  const ordered = [...variants].sort(
    (a, b) =>
      a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
  const unit = clampUnit(seed);
  switch (strategy) {
    case 'ROUND_ROBIN':
      return ordered[mod(bucket, ordered.length)] ?? null;
    case 'RANDOM':
      return ordered[Math.floor(unit * ordered.length)] ?? null;
    case 'WEIGHTED': {
      const weighted = ordered.filter((variant) => variant.weight > 0);
      if (weighted.length === 0) {
        return ordered[Math.floor(unit * ordered.length)] ?? null;
      }
      const total = weighted.reduce((sum, variant) => sum + variant.weight, 0);
      let threshold = unit * total;
      for (const variant of weighted) {
        threshold -= variant.weight;
        if (threshold < 0) return variant;
      }
      return weighted[weighted.length - 1] ?? null;
    }
  }
};
