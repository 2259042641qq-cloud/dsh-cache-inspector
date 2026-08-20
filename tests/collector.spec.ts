import { describe, expect, it } from 'vitest'
import { CacheInspectorCollector } from '../src/collector.js'
import type { DiagnosticRecordV1 } from '../src/types.js'
import {
  assistantMessageEvent,
  DEFAULT_CONFIG,
  fakeSession,
  headerEvent,
  stepEndEvent,
  usageChunkEvent,
} from './helpers.js'

describe('cache inspector collector', () => {
  it('uses assistant message usage as the authoritative successful call', () => {
    const records: DiagnosticRecordV1[] = []
    const collector = new CacheInspectorCollector(DEFAULT_CONFIG, {
      onRecord: record => records.push(record),
    })
    const fake = fakeSession()
    fake.dispatch(headerEvent(0, { system: 'do not export me' }), collector.handle.bind(collector))
    fake.dispatch(usageChunkEvent(1, 1, 1, {
      inputTokens: 20,
      outputTokens: 5,
      cacheReadTokens: 80,
    }), collector.handle.bind(collector))
    fake.dispatch(assistantMessageEvent(2, 1, 1, {
      inputTokens: 20,
      outputTokens: 5,
      cacheReadTokens: 80,
    }, [1]), collector.handle.bind(collector))

    expect(records).toHaveLength(1)
    expect(records[0]?.usageSource).toBe('assistant-message')
    expect(records[0]?.cacheHitRate).toBe(0.8)
    expect(JSON.stringify(records[0])).not.toContain('do not export me')
    expect(records[0]?.sessionId).not.toContain('session-secret-id')
  })

  it('records a usage-only failed or interrupted attempt at step end', () => {
    const records: DiagnosticRecordV1[] = []
    const collector = new CacheInspectorCollector(DEFAULT_CONFIG, {
      onRecord: record => records.push(record),
    })
    const fake = fakeSession()
    fake.dispatch(headerEvent(0), collector.handle.bind(collector))
    fake.dispatch(usageChunkEvent(1, 1, 1, {
      inputTokens: 100,
      outputTokens: 0,
    }), collector.handle.bind(collector))
    fake.dispatch(stepEndEvent(2, 1, 1), collector.handle.bind(collector))

    expect(records).toHaveLength(1)
    expect(records[0]?.usageSource).toBe('usage-chunk')
    expect(records[0]?.findings).toContain('CACHE_METRICS_UNREPORTED')
  })

  it('rebuilds historical totals without re-emitting old records', () => {
    const records: DiagnosticRecordV1[] = []
    const collector = new CacheInspectorCollector(DEFAULT_CONFIG, {
      onRecord: record => records.push(record),
    })
    const fake = fakeSession()
    fake.events.push(
      headerEvent(0),
      assistantMessageEvent(1, 1, 1, {
        inputTokens: 10,
        outputTokens: 2,
        cacheReadTokens: 90,
      }, []),
    )
    const summary = collector.summary(fake.session)
    expect(records).toHaveLength(0)
    expect(summary.totals.calls).toBe(1)
    expect(summary.cacheHitRate).toBe(0.9)
  })

  it('keeps interleaved sessions isolated', () => {
    const collector = new CacheInspectorCollector(DEFAULT_CONFIG)
    const first = fakeSession('one')
    const second = fakeSession('two')
    first.dispatch(headerEvent(0), collector.handle.bind(collector))
    second.dispatch(headerEvent(0), collector.handle.bind(collector))
    first.dispatch(assistantMessageEvent(1, 1, 1, {
      inputTokens: 10,
      outputTokens: 1,
      cacheReadTokens: 90,
    }, []), collector.handle.bind(collector))
    second.dispatch(assistantMessageEvent(1, 1, 1, {
      inputTokens: 90,
      outputTokens: 1,
      cacheReadTokens: 10,
    }, []), collector.handle.bind(collector))
    expect(collector.summary(first.session).cacheHitRate).toBe(0.9)
    expect(collector.summary(second.session).cacheHitRate).toBe(0.1)
  })

  it('excludes unreported calls from the aggregate hit-rate denominator', () => {
    const collector = new CacheInspectorCollector(DEFAULT_CONFIG)
    const fake = fakeSession()
    fake.dispatch(headerEvent(0), collector.handle.bind(collector))
    fake.dispatch(assistantMessageEvent(1, 1, 1, {
      inputTokens: 10,
      outputTokens: 1,
      cacheReadTokens: 90,
    }, []), collector.handle.bind(collector))
    fake.dispatch(assistantMessageEvent(2, 2, 1, {
      inputTokens: 900,
      outputTokens: 1,
    }, []), collector.handle.bind(collector))
    const summary = collector.summary(fake.session)
    expect(summary.totals.calls).toBe(2)
    expect(summary.totals.callsWithCacheMetrics).toBe(1)
    expect(summary.cacheHitRate).toBe(0.9)
  })

  it('does not finalize an in-flight usage chunk when a summary is requested', () => {
    const records: DiagnosticRecordV1[] = []
    const collector = new CacheInspectorCollector(DEFAULT_CONFIG, {
      onRecord: record => records.push(record),
    })
    const fake = fakeSession()
    fake.dispatch(headerEvent(0), collector.handle.bind(collector))
    fake.dispatch(usageChunkEvent(1, 1, 1, {
      inputTokens: 10,
      outputTokens: 1,
      cacheReadTokens: 90,
    }), collector.handle.bind(collector))
    expect(collector.summary(fake.session).totals.calls).toBe(0)
    fake.dispatch(assistantMessageEvent(2, 1, 1, {
      inputTokens: 10,
      outputTokens: 1,
      cacheReadTokens: 90,
    }, [1]), collector.handle.bind(collector))
    expect(records).toHaveLength(1)
    expect(collector.summary(fake.session).totals.calls).toBe(1)
  })
})
