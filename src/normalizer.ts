import type { HarnessTokenUsage, NormalizedUsage } from './types.js'

function nonNegative(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0
}

function optionalNonNegative(value: number | undefined): number | undefined {
  return value === undefined ? undefined : nonNegative(value)
}

/** Convert Harness' provider-neutral, disjoint counters into the export schema. */
export function normalizeUsage(usage: HarnessTokenUsage): NormalizedUsage {
  const cacheReadTokens = optionalNonNegative(usage.cacheReadTokens)
  const cacheWriteTokens = optionalNonNegative(usage.cacheWriteTokens)
  const reasoningTokens = optionalNonNegative(usage.reasoningTokens)
  return {
    uncachedInputTokens: nonNegative(usage.inputTokens),
    outputTokens: nonNegative(usage.outputTokens),
    ...(cacheReadTokens === undefined ? {} : { cacheReadTokens }),
    ...(cacheWriteTokens === undefined ? {} : { cacheWriteTokens }),
    ...(reasoningTokens === undefined ? {} : { reasoningTokens }),
  }
}

export function cacheMetricsReported(usage: NormalizedUsage): boolean {
  return usage.cacheReadTokens !== undefined || usage.cacheWriteTokens !== undefined
}

/**
 * Cached reads divided by all disjoint input buckets. DeepSeek does not report
 * cache writes, so this reduces to read / (uncached + read) there.
 */
export function calculateCacheHitRate(usage: NormalizedUsage): number | undefined {
  if (!cacheMetricsReported(usage)) return undefined
  const denominator = usage.uncachedInputTokens
    + (usage.cacheReadTokens ?? 0)
    + (usage.cacheWriteTokens ?? 0)
  if (denominator === 0) return undefined
  return (usage.cacheReadTokens ?? 0) / denominator
}
