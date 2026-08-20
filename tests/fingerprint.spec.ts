import { describe, expect, it } from 'vitest'
import { fingerprintHeader } from '../src/fingerprint.js'

const alpha = { name: 'alpha', description: 'first', parameters: { type: 'object' } }
const beta = { name: 'beta', description: 'second', parameters: { type: 'object' } }

describe('request header fingerprinting', () => {
  it('never copies system prompt text into the fingerprint', () => {
    const secret = 'PRIVATE_SYSTEM_PROMPT_9f7291'
    const result = fingerprintHeader({
      config: { provider: 'test', model: 'model' },
      system: secret,
      tools: [alpha],
    }, 1, 'initial')
    expect(result.systemBytes).toBe(Buffer.byteLength(secret))
    expect(JSON.stringify(result)).not.toContain(secret)
  })

  it('preserves exact tool order while also producing an order-insensitive hash', () => {
    const first = fingerprintHeader({
      config: { provider: 'test', model: 'model' },
      tools: [alpha, beta],
    }, 1, 'initial')
    const reordered = fingerprintHeader({
      config: { provider: 'test', model: 'model' },
      tools: [beta, alpha],
    }, 2, 'change')
    expect(first.toolsHash).not.toBe(reordered.toolsHash)
    expect(first.toolOrderHash).not.toBe(reordered.toolOrderHash)
    expect(first.toolsSemanticHash).toBe(reordered.toolsSemanticHash)
  })

  it('is stable across object key insertion order', () => {
    const first = fingerprintHeader({
      config: { provider: 'test', model: 'model', temperature: 0.2 },
    }, 1, 'initial')
    const second = fingerprintHeader({
      config: { temperature: 0.2, model: 'model', provider: 'test' },
    }, 2, 'resume')
    expect(first.configHash).toBe(second.configHash)
  })
})
