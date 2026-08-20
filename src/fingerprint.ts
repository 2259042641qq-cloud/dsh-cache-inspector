import { createHash } from 'node:crypto'
import type { EpochHeader } from '@deepseek-ai/dsh-session'
import type { HeaderFingerprint } from './types.js'

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const encoded = JSON.stringify(value)
    return encoded === undefined ? 'null' : encoded
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => canonicalJson(item)).join(',')}]`
  }
  const record = value as Record<string, unknown>
  const entries = Object.keys(record)
    .filter(key => record[key] !== undefined)
    .sort()
    .map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
  return `{${entries.join(',')}}`
}

export function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

export function hashJson(value: unknown): string {
  return sha256(canonicalJson(value))
}

export function fingerprintHeader(
  header: Readonly<EpochHeader>,
  seq: number,
  reason: HeaderFingerprint['headerReason'],
): HeaderFingerprint {
  const system = header.system
  const tools = header.tools ?? []
  const semanticTools = [...tools].sort((left, right) => {
    if (left.name !== right.name) return left.name < right.name ? -1 : 1
    const leftJson = canonicalJson(left)
    const rightJson = canonicalJson(right)
    return leftJson === rightJson ? 0 : leftJson < rightJson ? -1 : 1
  })
  const configWithDefaults = {
    config: header.config,
    adapterDefaults: header.adapterDefaults ?? null,
  }
  return {
    headerHash: hashJson(header),
    headerSeq: seq,
    headerReason: reason,
    provider: header.config.provider,
    model: header.config.model,
    systemHash: hashJson(system ?? null),
    systemBytes: system === undefined ? 0 : Buffer.byteLength(system, 'utf8'),
    toolsHash: hashJson(tools),
    toolsSemanticHash: hashJson(semanticTools),
    toolOrderHash: hashJson(tools.map(tool => tool.name)),
    toolCount: tools.length,
    configHash: hashJson(configWithDefaults),
  }
}
