import { describe, expect, it } from 'vitest'
import { containsSensitivePatterns, redactSensitive } from '../../src/core/sensitive.ts'

describe('sensitive filtering', () => {
  it('redacts API keys', () => {
    const input = 'use sk-abc1234567890abcdef to call the API'
    const output = redactSensitive(input)
    expect(output).toContain('[REDACTED_API_KEY]')
    expect(output).not.toContain('sk-abc1234567890abcdef')
  })

  it('redacts emails', () => {
    const input = 'contact me at user@example.com please'
    const output = redactSensitive(input)
    expect(output).toContain('[REDACTED_EMAIL]')
    expect(output).not.toContain('user@example.com')
  })

  it('detects sensitive patterns', () => {
    expect(containsSensitivePatterns('my key is sk-1234567890abcdef')).toBe(true)
    expect(containsSensitivePatterns('just normal text')).toBe(false)
  })
})
