import type {
  AnalyzerOptions,
  DiagnosticRecordV1,
  FindingCode,
  HeaderFingerprint,
  NormalizedUsage,
} from './types.js'
import { cacheMetricsReported, calculateCacheHitRate } from './normalizer.js'

function compareEnvelope(current: HeaderFingerprint, previous: HeaderFingerprint): FindingCode[] {
  const findings: FindingCode[] = []
  if (current.provider !== previous.provider) findings.push('PROVIDER_CHANGED')
  if (current.model !== previous.model) findings.push('MODEL_CHANGED')
  if (current.configHash !== previous.configHash) findings.push('CONFIG_CHANGED')
  if (current.systemHash !== previous.systemHash) findings.push('SYSTEM_PROMPT_CHANGED')
  if (current.toolsHash !== previous.toolsHash) {
    if (current.toolsSemanticHash === previous.toolsSemanticHash) {
      findings.push('TOOL_ORDER_CHANGED')
    } else {
      findings.push('TOOLS_CHANGED')
    }
  }
  return findings
}

export function analyzeCall(
  usage: NormalizedUsage,
  envelope: HeaderFingerprint,
  previous: DiagnosticRecordV1 | undefined,
  options: AnalyzerOptions,
): { cacheHitRate?: number; findings: FindingCode[] } {
  const rate = calculateCacheHitRate(usage)
  const findings = previous === undefined
    ? ['COLD_START' as const]
    : compareEnvelope(envelope, previous.envelope)

  if (!cacheMetricsReported(usage)) {
    findings.push('CACHE_METRICS_UNREPORTED')
  } else {
    const totalInput = usage.uncachedInputTokens
      + (usage.cacheReadTokens ?? 0)
      + (usage.cacheWriteTokens ?? 0)
    if (rate !== undefined && totalInput >= options.minimumInputTokens
      && rate < options.warnBelowHitRate) {
      findings.push('CACHE_HIT_RATE_LOW')
    }
    const comparable = previous !== undefined
      && previous.provider === envelope.provider
      && previous.model === envelope.model
      && previous.cacheHitRate !== undefined
    if (comparable && rate !== undefined
      && previous.cacheHitRate! - rate >= options.warnOnDropPercentagePoints) {
      findings.push('CACHE_HIT_RATE_DROPPED')
    }
  }

  return {
    ...(rate === undefined ? {} : { cacheHitRate: rate }),
    findings,
  }
}
