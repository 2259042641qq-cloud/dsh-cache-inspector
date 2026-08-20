import type { DiagnosticRecordV1, SessionSummary } from '../types.js'

export function formatPercent(value: number | undefined): string {
  return value === undefined ? 'unreported' : `${(value * 100).toFixed(1)}%`
}

export function formatRecord(record: DiagnosticRecordV1): string {
  const findings = record.findings.length === 0 ? 'none' : record.findings.join(',')
  return [
    `[cache-inspector] session=${record.sessionId}`,
    `turn=${record.turn}`,
    `step=${record.step}`,
    `model=${record.provider}/${record.model}`,
    `uncached=${record.usage.uncachedInputTokens}`,
    `read=${record.usage.cacheReadTokens ?? 'unreported'}`,
    `write=${record.usage.cacheWriteTokens ?? 'unreported'}`,
    `hit=${formatPercent(record.cacheHitRate)}`,
    `findings=${findings}`,
  ].join(' ')
}

export function formatSummary(summary: SessionSummary): string {
  if (summary.totals.calls === 0) {
    return `Cache inspector: no model usage has been recorded for session ${summary.sessionId}.`
  }
  return [
    `Cache inspector — session ${summary.sessionId}`,
    `Calls: ${summary.totals.calls} (${summary.totals.callsWithCacheMetrics} reported cache metrics)`,
    `Input: ${summary.totals.uncachedInputTokens} uncached, ${summary.totals.cacheReadTokens} cache read, ${summary.totals.cacheWriteTokens} cache write`,
    `Output: ${summary.totals.outputTokens}`,
    `Aggregate cache hit rate: ${formatPercent(summary.cacheHitRate)}`,
  ].join('\n')
}

export function formatLastRecord(summary: SessionSummary): string {
  const record = summary.lastRecord
  if (record === undefined) return formatSummary(summary)
  return [
    `Last cache sample — turn ${record.turn}, step ${record.step}`,
    `Model: ${record.provider}/${record.model}`,
    `Input: ${record.usage.uncachedInputTokens} uncached, ${record.usage.cacheReadTokens ?? 'unreported'} cache read, ${record.usage.cacheWriteTokens ?? 'unreported'} cache write`,
    `Cache hit rate: ${formatPercent(record.cacheHitRate)}`,
    `Findings: ${record.findings.length === 0 ? 'none' : record.findings.join(', ')}`,
  ].join('\n')
}
