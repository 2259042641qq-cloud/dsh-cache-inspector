import { describe, expect, it } from 'vitest'
import { cacheMetricsReported, calculateCacheHitRate, normalizeUsage } from '../src/normalizer.js'

describe('usage normalization', () => {
  it('calculates a DeepSeek hit rate from disjoint counters', () => {
    const usage = normalizeUsage({ inputTokens: 20, outputTokens: 5, cacheReadTokens: 80 })
    expect(cacheMetricsReported(usage)).toBe(true)
    expect(calculateCacheHitRate(usage)).toBe(0.8)
  })

  it('includes provider-reported cache writes in the input denominator', () => {
    const usage = normalizeUsage({
      inputTokens: 10,
      outputTokens: 5,
      cacheReadTokens: 70,
      cacheWriteTokens: 20,
    })
    expect(calculateCacheHitRate(usage)).toBe(0.7)
  })

  it('distinguishes missing metrics from a reported zero', () => {
    const missing = normalizeUsage({ inputTokens: 100, outputTokens: 5 })
    const zero = normalizeUsage({ inputTokens: 100, outputTokens: 5, cacheReadTokens: 0 })
    expect(cacheMetricsReported(missing)).toBe(false)
    expect(calculateCacheHitRate(missing)).toBeUndefined()
    expect(cacheMetricsReported(zero)).toBe(true)
    expect(calculateCacheHitRate(zero)).toBe(0)
  })

  it('does not divide by zero', () => {
    const usage = normalizeUsage({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 })
    expect(calculateCacheHitRate(usage)).toBeUndefined()
  })
})
