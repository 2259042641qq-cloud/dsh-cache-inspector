import type { Context } from '@deepseek-ai/cordis'
import type { CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import type { CacheInspectorCollector } from './collector.js'
import { formatLastRecord, formatSummary } from './reporters/console.js'

const USAGE = 'Usage: /cache [last]'

function handleCommand(
  collector: CacheInspectorCollector,
  invocation: CommandInvocation,
): CommandResult {
  const argument = invocation.rawInput.trim().toLowerCase()
  const summary = collector.summary(invocation.agent.session)
  if (argument === '') return { kind: 'success', text: formatSummary(summary) }
  if (argument === 'last') return { kind: 'success', text: formatLastRecord(summary) }
  return { kind: 'error', text: USAGE }
}

/** Register a human-only command. It does not enter the model's tool catalog. */
export function registerCacheCommand(ctx: Context, collector: CacheInspectorCollector): void {
  ctx.commands.register({
    name: 'cache',
    description: 'Show cache diagnostics for the current session',
    input: { hint: '[last]' },
    recordInput: false,
    handler: invocation => handleCommand(collector, invocation),
  })
}
