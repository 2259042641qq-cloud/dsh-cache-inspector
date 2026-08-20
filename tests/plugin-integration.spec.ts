import { Context } from '@deepseek-ai/cordis'
import CommandRuntime from '@deepseek-ai/dsh-commands'
import { MessageId } from '@deepseek-ai/dsh-llm'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import * as cacheInspector from '../src/index.js'
import { DEFAULT_CONFIG } from './helpers.js'

describe('Cordis plugin integration', () => {
  it('loads with the real command service and registers a human-only cache command', async () => {
    const ctx = new Context()
    await ctx.plugin(CommandRuntime)
    const fiber = await ctx.plugin(cacheInspector, {
      ...DEFAULT_CONFIG,
      consoleSummary: false,
    })

    const session = Session.create(SessionId('integration-session'))
    session.append('request/header', {
      header: { config: { provider: 'deepseek-official', model: 'deepseek-chat' } },
      reason: 'initial',
    })
    session.append('assistant/message', {
      turn: 1,
      step: 1,
      message: {
        id: MessageId('integration-message'),
        role: 'assistant',
        content: [],
        source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-chat' },
      },
      usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 90 },
    }, { surfaceOp: 'append', sourceEventSeqs: [] })
    const agent = { session } as Parameters<CommandRuntime['execute']>[0]

    const execution = await ctx.commands.execute(agent, '/cache', [], new AbortController().signal)
    expect(execution?.result.kind).toBe('success')
    expect(execution?.result.text).toContain('Aggregate cache hit rate: 90.0%')
    expect(ctx.commands.list(agent).map(command => command.name)).toContain('cache')

    await fiber.dispose()
    expect(ctx.commands.list(agent).map(command => command.name)).not.toContain('cache')
  })
})
