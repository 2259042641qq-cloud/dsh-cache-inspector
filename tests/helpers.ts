import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { Config } from '../src/config.js'

export const DEFAULT_CONFIG: Config = {
  enabled: true,
  consoleSummary: true,
  persistJsonl: false,
  outputPath: './cache-diagnostics.jsonl',
  warnBelowHitRate: 0.5,
  warnOnDropPercentagePoints: 0.2,
  minimumInputTokens: 0,
  redactSessionId: true,
  reportEveryCalls: 1,
  maxRecordsPerSession: 1000,
}

export interface FakeSession {
  session: Session
  events: SessionEvent[]
  dispatch(event: SessionEvent, listener: (session: Session, event: SessionEvent) => void): void
}

export function fakeSession(id = 'session-secret-id'): FakeSession {
  const events: SessionEvent[] = []
  const session = {
    id,
    get events() {
      return events
    },
  } as unknown as Session
  return {
    session,
    events,
    dispatch(event, listener) {
      events.push(event)
      listener(session, event)
    },
  }
}

export function headerEvent(
  seq: number,
  options: {
    provider?: string
    model?: string
    system?: string
    tools?: Array<{ name: string; description: string; parameters: Record<string, unknown> }>
    reason?: 'initial' | 'resume' | 'change'
  } = {},
): SessionEvent {
  return {
    type: 'request/header',
    seq,
    time: 1_700_000_000_000 + seq,
    data: {
      header: {
        config: {
          provider: options.provider ?? 'deepseek-official',
          model: options.model ?? 'deepseek-chat',
        },
        ...(options.system === undefined ? {} : { system: options.system }),
        ...(options.tools === undefined ? {} : { tools: options.tools }),
      },
      reason: options.reason ?? 'initial',
    },
  } as SessionEvent
}

export function usageChunkEvent(
  seq: number,
  turn: number,
  step: number,
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number },
): SessionEvent {
  return {
    type: 'assistant/chunk',
    seq,
    time: 1_700_000_000_000 + seq,
    data: { turn, step, chunk: { type: 'usage', usage } },
  } as SessionEvent
}

export function assistantMessageEvent(
  seq: number,
  turn: number,
  step: number,
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number } | undefined,
  sourceEventSeqs?: number[],
): SessionEvent {
  return {
    type: 'assistant/message',
    seq,
    time: 1_700_000_000_000 + seq,
    data: {
      turn,
      step,
      message: {
        id: `message-${seq}`,
        role: 'assistant',
        content: [],
        source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-chat' },
      },
      ...(usage === undefined ? {} : { usage }),
    },
    surfaceOp: 'append',
    ...(sourceEventSeqs === undefined ? {} : { sourceEventSeqs }),
  } as unknown as SessionEvent
}

export function stepEndEvent(seq: number, turn: number, step: number): SessionEvent {
  return {
    type: 'step/end',
    seq,
    time: 1_700_000_000_000 + seq,
    data: { turn, step },
  } as SessionEvent
}
