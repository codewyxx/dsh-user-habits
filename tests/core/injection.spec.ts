import { describe, expect, it } from 'vitest'
import { estimateTokens, formatInjection, pickSummary } from '../../src/core/injection.ts'
import type { HabitSummary, HabitTag } from '../../src/core/types.ts'

const SUMMARY: HabitSummary = {
  id: 'summary_1',
  scope: { projectId: 'p1', scene: 'coding' },
  content: '用户偏好中文注释，写代码前通常先写测试。',
  sourceSessions: ['s1'],
  updatedAt: '2026-01-01T00:00:00.000Z',
  status: 'active',
}

const TAG: HabitTag = {
  id: 'tag_1',
  level: 'user',
  scope: { projectId: null, scene: 'coding' },
  tag: '偏好中文注释',
  confidence: 0.9,
  occurrences: 3,
  sourceSessions: ['s1'],
  firstSeenAt: '2026-01-01T00:00:00.000Z',
  lastSeenAt: '2026-01-01T00:00:00.000Z',
  status: 'active',
  userEdited: false,
}

describe('injection formatting', () => {
  it('formats summary and core tags', () => {
    const payload = formatInjection(SUMMARY, [TAG], { coreTagLimit: 5 })
    expect(payload).toContain('[用户偏好摘要]')
    expect(payload).toContain('偏好中文注释')
    expect(payload).toContain('仅供参考')
  })

  it('does not include disabled tags', () => {
    const disabled = { ...TAG, id: 'tag_disabled', tag: '禁用标签', status: 'disabled' as const }
    const payload = formatInjection(null, [TAG, disabled], { coreTagLimit: 5 })
    expect(payload).toContain('偏好中文注释')
    expect(payload).not.toContain('禁用标签')
  })

  it('picks the first active summary', () => {
    const summary = pickSummary([SUMMARY])
    expect(summary?.id).toBe('summary_1')
  })

  it('estimates tokens', () => {
    expect(estimateTokens('12345678')).toBe(2)
  })
})
