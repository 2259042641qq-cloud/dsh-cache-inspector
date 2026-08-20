import type { EpochHeader, Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { TokenUsage } from '@deepseek-ai/dsh-llm'
import { analyzeCall } from './analyzer.js'
import type { Config } from './config.js'
import { fingerprintHeader, hashJson, sha256 } from './fingerprint.js'
import { cacheMetricsReported, normalizeUsage } from './normalizer.js'
import { DiagnosticStore } from './store.js'
import type {
  DiagnosticRecordV1,
  HeaderFingerprint,
  SessionSummary,
  SessionTotals,
  UsageSource,
} from './types.js'
import { DIAGNOSTIC_SCHEMA_VERSION } from './types.js'

interface PendingUsage {
  seq: number
  time: number
  turn: number
  step: number
  usage: Readonly<TokenUsage>
}

interface RuntimeState {
  currentEnvelope?: HeaderFingerprint
  readonly pendingUsage: Map<string, PendingUsage[]>
}

export interface CollectorCallbacks {
  onRecord?: (record: DiagnosticRecordV1, totals: SessionTotals) => void
}

function stepKey(turn: number, step: number): string {
  return `${turn}:${step}`
}

function unknownEnvelope(): HeaderFingerprint {
  const unknown = sha256('unknown')
  return {
    headerHash: unknown,
    headerSeq: -1,
    headerReason: 'unknown',
    provider: 'unknown',
    model: 'unknown',
    systemHash: hashJson(null),
    systemBytes: 0,
    toolsHash: hashJson([]),
    toolsSemanticHash: hashJson([]),
    toolOrderHash: hashJson([]),
    toolCount: 0,
    configHash: unknown,
  }
}

export class CacheInspectorCollector {
  private readonly runtime = new WeakMap<object, RuntimeState>()
  private readonly store: DiagnosticStore

  constructor(
    private readonly config: Config,
    private readonly callbacks: CollectorCallbacks = {},
  ) {
    this.store = new DiagnosticStore(config.maxRecordsPerSession)
  }

  private safeSessionId(session: Pick<Session, 'id'>): string {
    const id = String(session.id)
    return this.config.redactSessionId ? `sha256:${sha256(id).slice(0, 16)}` : id
  }

  private stateFor(session: Session, beforeSeq: number): RuntimeState {
    const existing = this.runtime.get(session)
    if (existing !== undefined) return existing
    const state: RuntimeState = { pendingUsage: new Map() }
    this.runtime.set(session, state)
    for (const historical of session.events) {
      if (historical.seq >= beforeSeq) break
      this.process(session, historical, state, false)
    }
    return state
  }

  handle(session: Session, event: SessionEvent): void {
    const state = this.stateFor(session, event.seq)
    this.process(session, event, state, true)
  }

  summary(session: Session): SessionSummary {
    this.stateFor(session, Number.POSITIVE_INFINITY)
    return this.store.summary(session, this.safeSessionId(session))
  }

  /** Finalize usage-only attempts when the owning live session is disposed. */
  finalize(session: Session): void {
    const state = this.stateFor(session, Number.POSITIVE_INFINITY)
    this.flushAllPending(session, state, true)
  }

  private process(session: Session, event: SessionEvent, state: RuntimeState, emit: boolean): void {
    switch (event.type) {
      case 'request/header':
        state.currentEnvelope = fingerprintHeader(
          event.data.header as EpochHeader,
          event.seq,
          event.data.reason,
        )
        return
      case 'assistant/chunk':
        if (event.data.chunk.type !== 'usage') return
        this.addPending(state, {
          seq: event.seq,
          time: event.time,
          turn: event.data.turn,
          step: event.data.step,
          usage: event.data.chunk.usage,
        })
        return
      case 'assistant/message':
        this.handleAssistantMessage(session, event, state, emit)
        return
      case 'step/end':
        this.flushStepPending(session, state, event.data.turn, event.data.step, emit)
        return
      case 'turn/end':
        this.flushTurnPending(session, state, event.data.turn, emit)
        return
      default:
        return
    }
  }

  private addPending(state: RuntimeState, pending: PendingUsage): void {
    const key = stepKey(pending.turn, pending.step)
    const values = state.pendingUsage.get(key) ?? []
    values.push(pending)
    state.pendingUsage.set(key, values)
  }

  private handleAssistantMessage(
    session: Session,
    event: Extract<SessionEvent, { type: 'assistant/message' }>,
    state: RuntimeState,
    emit: boolean,
  ): void {
    const { turn, step, usage } = event.data
    const key = stepKey(turn, step)
    const pending = state.pendingUsage.get(key) ?? []
    if (usage === undefined) return

    const sources = event.sourceEventSeqs
    if (sources === undefined) {
      for (const failed of pending.slice(0, -1)) this.recordPending(session, state, failed, emit)
    } else {
      const consumed = new Set(sources)
      for (const failed of pending) {
        if (!consumed.has(failed.seq)) this.recordPending(session, state, failed, emit)
      }
    }
    state.pendingUsage.delete(key)
    this.recordUsage(session, state, {
      seq: event.seq,
      time: event.time,
      turn,
      step,
      usage,
    }, 'assistant-message', emit)
  }

  private recordPending(session: Session, state: RuntimeState, pending: PendingUsage, emit: boolean): void {
    this.recordUsage(session, state, pending, 'usage-chunk', emit)
  }

  private recordUsage(
    session: Session,
    state: RuntimeState,
    pending: PendingUsage,
    source: UsageSource,
    emit: boolean,
  ): void {
    const usage = normalizeUsage(pending.usage)
    const envelope = state.currentEnvelope ?? unknownEnvelope()
    const previous = this.store.previous(session)
    const analysis = analyzeCall(usage, envelope, previous, this.config)
    const record: DiagnosticRecordV1 = {
      schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
      timestamp: new Date(pending.time).toISOString(),
      sessionId: this.safeSessionId(session),
      eventSeq: pending.seq,
      turn: pending.turn,
      step: pending.step,
      provider: envelope.provider,
      model: envelope.model,
      usage,
      cacheMetricsReported: cacheMetricsReported(usage),
      ...(analysis.cacheHitRate === undefined ? {} : { cacheHitRate: analysis.cacheHitRate }),
      envelope,
      findings: analysis.findings,
      usageSource: source,
    }
    const totals = this.store.add(session, record.sessionId, record)
    if (emit) this.callbacks.onRecord?.(record, totals)
  }

  private flushStepPending(
    session: Session,
    state: RuntimeState,
    turn: number,
    step: number,
    emit: boolean,
  ): void {
    const key = stepKey(turn, step)
    const pending = state.pendingUsage.get(key) ?? []
    for (const value of pending) this.recordPending(session, state, value, emit)
    state.pendingUsage.delete(key)
  }

  private flushTurnPending(session: Session, state: RuntimeState, turn: number, emit: boolean): void {
    for (const [key, pending] of state.pendingUsage) {
      if (!key.startsWith(`${turn}:`)) continue
      for (const value of pending) this.recordPending(session, state, value, emit)
      state.pendingUsage.delete(key)
    }
  }

  private flushAllPending(session: Session, state: RuntimeState, emit: boolean): void {
    for (const pending of state.pendingUsage.values()) {
      for (const value of pending) this.recordPending(session, state, value, emit)
    }
    state.pendingUsage.clear()
  }
}
