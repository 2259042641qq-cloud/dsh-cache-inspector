import Schema from '@deepseek-ai/schemastery'

export interface Config {
  enabled: boolean
  consoleSummary: boolean
  persistJsonl: boolean
  outputPath: string
  warnBelowHitRate: number
  warnOnDropPercentagePoints: number
  minimumInputTokens: number
  redactSessionId: boolean
  reportEveryCalls: number
  maxRecordsPerSession: number
}

export const Config: Schema<Config> = Schema.object({
  enabled: Schema.boolean().default(true),
  consoleSummary: Schema.boolean().default(true),
  persistJsonl: Schema.boolean().default(false),
  outputPath: Schema.string().default('./cache-diagnostics.jsonl'),
  warnBelowHitRate: Schema.number().min(0).max(1).default(0.5),
  warnOnDropPercentagePoints: Schema.number().min(0).max(1).default(0.2),
  minimumInputTokens: Schema.number().step(1).min(0).default(500),
  redactSessionId: Schema.boolean().default(true),
  reportEveryCalls: Schema.number().step(1).min(1).default(1),
  maxRecordsPerSession: Schema.number().step(1).min(1).default(1000),
})
