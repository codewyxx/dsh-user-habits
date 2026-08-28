import { describe, expect, it } from 'vitest'
import { isNoiseTag, normalizeExtractionResult } from '../../src/core/normalize.ts'
import type { ExtractionResult } from '../../src/core/types.ts'

describe('normalizeExtractionResult', () => {
  it('drops framework noise tags', () => {
    const result: ExtractionResult = {
      tags: [
        { level: 'scene', scope: { projectId: 'p1', scene: 'general' }, tag: 'call', confidence: 0.5 },
        { level: 'scene', scope: { projectId: 'p1', scene: 'general' }, tag: '常用工具 result', confidence: 0.5 },
        { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文回复', confidence: 0.8 },
      ],
    }
    const normalized = normalizeExtractionResult(result)
    expect(normalized.tags.map((tag) => tag.tag)).toEqual(['偏好中文回复'])
  })

  it('merges duplicate tags and keeps highest confidence', () => {
    const result: ExtractionResult = {
      tags: [
        { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文回复', confidence: 0.6 },
        { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文回复。', confidence: 0.9 },
      ],
    }
    const normalized = normalizeExtractionResult(result)
    expect(normalized.tags).toHaveLength(1)
    expect(normalized.tags[0]?.confidence).toBe(0.9)
  })

  it('isNoiseTag recognizes common noise', () => {
    expect(isNoiseTag('call')).toBe(true)
    expect(isNoiseTag('result')).toBe(true)
    expect(isNoiseTag('常用工具 result')).toBe(true)
    expect(isNoiseTag('偏好中文回复')).toBe(false)
  })
})
