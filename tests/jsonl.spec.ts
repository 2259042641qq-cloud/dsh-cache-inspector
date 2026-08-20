import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { JsonlReporter } from '../src/reporters/jsonl.js'
import type { DiagnosticRecordV1 } from '../src/types.js'

const cleanup: string[] = []

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

describe('JSONL reporter', () => {
  it('writes one complete metadata-only line', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-cache-inspector-'))
    cleanup.push(root)
    const output = join(root, 'nested', 'diagnostics.jsonl')
    const errors: unknown[] = []
    const reporter = new JsonlReporter(output, error => errors.push(error))
    const record: DiagnosticRecordV1 = {
      schemaVersion: 1,
      timestamp: new Date(0).toISOString(),
      sessionId: 'sha256:abc',
      eventSeq: 3,
      turn: 1,
      step: 1,
      provider: 'test',
      model: 'model',
      usage: { uncachedInputTokens: 10, cacheReadTokens: 90, outputTokens: 2 },
      cacheMetricsReported: true,
      cacheHitRate: 0.9,
      envelope: {
        headerHash: 'a',
        headerSeq: 0,
        headerReason: 'initial',
        provider: 'test',
        model: 'model',
        systemHash: 'b',
        systemBytes: 100,
        toolsHash: 'c',
        toolsSemanticHash: 'c',
        toolOrderHash: 'd',
        toolCount: 0,
        configHash: 'e',
      },
      findings: ['COLD_START'],
      usageSource: 'assistant-message',
    }
    reporter.append(record)
    await reporter.flush()
    expect(errors).toEqual([])
    const text = await readFile(output, 'utf8')
    expect(text.trim().split('\n')).toHaveLength(1)
    expect(JSON.parse(text)).toEqual(record)
  })
})
