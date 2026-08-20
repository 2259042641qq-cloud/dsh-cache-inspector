import { describe, expect, it } from 'vitest'
import { analyzeCall } from '../src/analyzer.js'
import { fingerprintHeader } from '../src/fingerprint.js'
import { normalizeUsage } from '../src/normalizer.js'
import type { DiagnosticRecordV1 } from '../src/types.js'

const options = {
  warnBelowHitRate: 0.5,
  warnOnDropPercentagePoints: 0.2,
  minimumInputTokens: 0,
}

function previousRecord(
  envelope: ReturnType<typeof fingerprintHeader>,
  cacheHitRate = 0.8,
): DiagnosticRecordV1 {
  return {
    schemaVersion: 1,
    timestamp: new Date(0).toISOString(),
    sessionId: 'redacted',
    eventSeq: 1,
    turn: 1,
    step: 1,
    provider: envelope.provider,
    model: envelope.model,
    usage: { uncachedInputTokens: 20, cacheReadTokens: 80, outputTokens: 1 },
    cacheMetricsReported: true,
    cacheHitRate,
    envelope,
    findings: [],
    usageSource: 'assistant-message',
  }
}

describe('diagnostic rules', () => {
  it('classifies an order-only tool change', () => {
    const one = { name: 'one', description: '1', parameters: {} }
    const two = { name: 'two', description: '2', parameters: {} }
    const before = fingerprintHeader({
      config: { provider: 'test', model: 'm' },
      tools: [one, two],
    }, 1, 'initial')
    const after = fingerprintHeader({
      config: { provider: 'test', model: 'm' },
      tools: [two, one],
    }, 2, 'change')
    const result = analyzeCall(
      normalizeUsage({ inputTokens: 20, outputTokens: 1, cacheReadTokens: 80 }),
      after,
      previousRecord(before),
      options,
    )
    expect(result.findings).toContain('TOOL_ORDER_CHANGED')
    expect(result.findings).not.toContain('TOOLS_CHANGED')
  })

  it('warns when a comparable hit rate drops by the configured amount', () => {
    const envelope = fingerprintHeader({ config: { provider: 'test', model: 'm' } }, 1, 'initial')
    const result = analyzeCall(
      normalizeUsage({ inputTokens: 80, outputTokens: 1, cacheReadTokens: 20 }),
      envelope,
      previousRecord(envelope, 0.8),
      options,
    )
    expect(result.findings).toContain('CACHE_HIT_RATE_LOW')
    expect(result.findings).toContain('CACHE_HIT_RATE_DROPPED')
  })

  it('does not compare hit rates across models', () => {
    const before = fingerprintHeader({ config: { provider: 'test', model: 'a' } }, 1, 'initial')
    const after = fingerprintHeader({ config: { provider: 'test', model: 'b' } }, 2, 'change')
    const result = analyzeCall(
      normalizeUsage({ inputTokens: 80, outputTokens: 1, cacheReadTokens: 20 }),
      after,
      previousRecord(before, 0.8),
      options,
    )
    expect(result.findings).toContain('MODEL_CHANGED')
    expect(result.findings).not.toContain('CACHE_HIT_RATE_DROPPED')
  })
})
