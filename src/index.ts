import type { Context } from '@deepseek-ai/cordis'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import { CacheInspectorCollector } from './collector.js'
import { registerCacheCommand } from './commands.js'
import { Config } from './config.js'
import type { Config as CacheInspectorConfig } from './config.js'
import { formatRecord } from './reporters/console.js'
import { JsonlReporter } from './reporters/jsonl.js'

export const name = 'cache-inspector'
export { Config }
export type { Config as CacheInspectorConfig } from './config.js'
export type {
  DiagnosticRecordV1,
  FindingCode,
  HeaderFingerprint,
  NormalizedUsage,
  SessionSummary,
  SessionTotals,
} from './types.js'

function renderError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function apply(ctx: Context, config: CacheInspectorConfig): void {
  if (!config.enabled) return

  const jsonl = config.persistJsonl
    ? new JsonlReporter(config.outputPath, (error) => {
        ctx.logger.warn(`[cache-inspector] JSONL write failed: ${renderError(error)}`)
      })
    : undefined

  if (jsonl !== undefined) {
    // Register the drain before event listeners so LIFO teardown removes
    // producers before it waits for the final queued write.
    ctx.effect(() => async () => {
      await jsonl.flush()
    }, 'cache-inspector JSONL drain')
  }

  const collector = new CacheInspectorCollector(config, {
    onRecord: (record, totals) => {
      if (config.consoleSummary && totals.calls % config.reportEveryCalls === 0) {
        ctx.logger.info(formatRecord(record))
      }
      jsonl?.append(record)
    },
  })

  ctx.on('session/event', (session: Session, event: SessionEvent) => {
    try {
      collector.handle(session, event)
    } catch (error: unknown) {
      ctx.logger.warn(`[cache-inspector] ignored diagnostic failure: ${renderError(error)}`)
    }
  })

  ctx.on('session/disposed', (session: Session) => {
    try {
      collector.finalize(session)
    } catch (error: unknown) {
      ctx.logger.warn(`[cache-inspector] ignored final diagnostic failure: ${renderError(error)}`)
    }
  })

  ctx.inject(['commands'], (commandCtx) => {
    registerCacheCommand(commandCtx, collector)
  })

}
