import type { TokenUsage } from '@deepseek-ai/dsh-llm'

export const DIAGNOSTIC_SCHEMA_VERSION = 1 as const

export type UsageSource = 'assistant-message' | 'usage-chunk'

export type FindingCode =
  | 'COLD_START'
  | 'PROVIDER_CHANGED'
  | 'MODEL_CHANGED'
  | 'CONFIG_CHANGED'
  | 'SYSTEM_PROMPT_CHANGED'
  | 'TOOLS_CHANGED'
  | 'TOOL_ORDER_CHANGED'
  | 'CACHE_METRICS_UNREPORTED'
  | 'CACHE_HIT_RATE_LOW'
  | 'CACHE_HIT_RATE_DROPPED'

export interface NormalizedUsage {
  /** Uncached input tokens. Harness usage counters are disjoint. */
  uncachedInputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  outputTokens: number
  reasoningTokens?: number
}

export interface HeaderFingerprint {
  headerHash: string
  headerSeq: number
  headerReason: 'initial' | 'resume' | 'change' | 'unknown'
  provider: string
  model: string
  systemHash: string
  systemBytes: number
  toolsHash: string
  toolsSemanticHash: string
  toolOrderHash: string
  toolCount: number
  configHash: string
}

export interface DiagnosticRecordV1 {
  schemaVersion: typeof DIAGNOSTIC_SCHEMA_VERSION
  timestamp: string
  sessionId: string
  eventSeq: number
  turn: number
  step: number
  provider: string
  model: string
  usage: NormalizedUsage
  cacheMetricsReported: boolean
  cacheHitRate?: number
  envelope: HeaderFingerprint
  findings: FindingCode[]
  usageSource: UsageSource
}

export interface SessionTotals {
  calls: number
  uncachedInputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  outputTokens: number
  callsWithCacheMetrics: number
}

export interface SessionSummary {
  sessionId: string
  totals: SessionTotals
  cacheHitRate?: number
  lastRecord?: DiagnosticRecordV1
  retainedRecords: number
}

export interface AnalyzerOptions {
  warnBelowHitRate: number
  warnOnDropPercentagePoints: number
  minimumInputTokens: number
}

export type HarnessTokenUsage = Readonly<TokenUsage>
