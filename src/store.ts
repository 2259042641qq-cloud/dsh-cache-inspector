import type { DiagnosticRecordV1, SessionSummary, SessionTotals } from './types.js'

export interface SessionIdentity {
  readonly id: string
}

interface StoredSession {
  readonly sessionId: string
  readonly records: DiagnosticRecordV1[]
  readonly totals: SessionTotals
  cacheRateDenominator: number
  lastRecord?: DiagnosticRecordV1
}

function emptyTotals(): SessionTotals {
  return {
    calls: 0,
    uncachedInputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    callsWithCacheMetrics: 0,
  }
}

export class DiagnosticStore {
  private readonly sessions = new WeakMap<object, StoredSession>()

  constructor(private readonly maxRecordsPerSession: number) {}

  private getOrCreate(session: SessionIdentity & object, sessionId: string): StoredSession {
    const existing = this.sessions.get(session)
    if (existing !== undefined) return existing
    const created: StoredSession = {
      sessionId,
      records: [],
      totals: emptyTotals(),
      cacheRateDenominator: 0,
    }
    this.sessions.set(session, created)
    return created
  }

  previous(session: SessionIdentity & object): DiagnosticRecordV1 | undefined {
    return this.sessions.get(session)?.lastRecord
  }

  add(session: SessionIdentity & object, sessionId: string, record: DiagnosticRecordV1): SessionTotals {
    const stored = this.getOrCreate(session, sessionId)
    stored.records.push(record)
    if (stored.records.length > this.maxRecordsPerSession) stored.records.shift()
    stored.lastRecord = record
    stored.totals.calls += 1
    stored.totals.uncachedInputTokens += record.usage.uncachedInputTokens
    stored.totals.cacheReadTokens += record.usage.cacheReadTokens ?? 0
    stored.totals.cacheWriteTokens += record.usage.cacheWriteTokens ?? 0
    stored.totals.outputTokens += record.usage.outputTokens
    if (record.cacheMetricsReported) {
      stored.totals.callsWithCacheMetrics += 1
      stored.cacheRateDenominator += record.usage.uncachedInputTokens
        + (record.usage.cacheReadTokens ?? 0)
        + (record.usage.cacheWriteTokens ?? 0)
    }
    return { ...stored.totals }
  }

  summary(session: SessionIdentity & object, sessionId: string): SessionSummary {
    const stored = this.getOrCreate(session, sessionId)
    const cacheHitRate = stored.totals.callsWithCacheMetrics > 0 && stored.cacheRateDenominator > 0
      ? stored.totals.cacheReadTokens / stored.cacheRateDenominator
      : undefined
    return {
      sessionId: stored.sessionId,
      totals: { ...stored.totals },
      ...(cacheHitRate === undefined ? {} : { cacheHitRate }),
      ...(stored.lastRecord === undefined ? {} : { lastRecord: stored.lastRecord }),
      retainedRecords: stored.records.length,
    }
  }
}
